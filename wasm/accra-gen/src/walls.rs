//! A chunk's compound walls and fences, every type of the wall tool (src/gen/wallStyles.ts WALL_MAT), for the walls job
//! (src/gen/walls.ts). Until 19 Dec 2026 all of them but the two mesh fences (fence.rs) were TypeScript there; Kobina
//! that day: "if anything in our fences set up can be in rust ... let's migrate", "all fence types btw".
//!
//! The page says what stands where, as rows (`Walls::load`: a line, its type, height, colour, options; the city's as its
//! edits left them, and the drawn ones, clipped to the chunk here); the gates ask for the wall nearest them (`near`) and
//! say what they cut (`build`); `build` makes every line into one mesh and `gates` adds the gates' piers and leaves. The
//! page reads the arrays where they lie (`spans`). The ground is read where it lies (`stand_on`: accra-ground's, the one
//! every generator stands on) and the forecourts are kept here (forecourts.rs), both since 19 Dec 2026; the page's own
//! functions (`Site`) are asked only where it stands the walls on a ground of its own (the checks) or a railway crosses.
//!
//! Value for value with the TypeScript (tools/fence/portcheck.mjs): the same numbers in the same order, JavaScript's
//! rounding and its hypot.
use crate::crash::{Chip, Crack, Dm, Gone};
use crate::forecourts::Forecourts;
use accra_ground::{GroundTerrain, TerrainRef};
use crate::fence::{point_along, Fence, Rgb, CHAIN, F_PAINT, P2, P3, WELDED};
use std::rc::Rc;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
extern "C" {
    /// the page's side of a build (src/gen/walls.ts): its ground, what it cuts out, and its fractures (src/destruct)
    pub type Site;
    #[wasm_bindgen(method, js_name = heightAt)]
    fn height_at(this: &Site, x: f64, y: f64) -> f64;
    #[wasm_bindgen(method)]
    fn cut(this: &Site, x: f64, y: f64) -> bool;
    /// a blow's fracture as it would lie with all the room it wants: where along it the blow is, how long it is. `hit`:
    /// what (1 a jersey unit), level, kJ, height, seed, the wall's height, thickness, whether precast panels
    #[wasm_bindgen(method)]
    pub fn placed(this: &Site, hit: &[f64]) -> Vec<f64>;
    /// ... made, in `before` and `after` metres of room (the same `hit`, then them, its serial, its type, whether the blow
    /// was in this chunk): where the blow is, how long, its foot's depth, whether it leaves a rest, whether its pieces
    /// are to be made. Its number is how many were made before it
    #[wasm_bindgen(method)]
    pub fn span(this: &Site, hit: &[f64]) -> Vec<f64>;
    /// span n's rest: its corners, its triangles (the first: where the broken faces begin), and its cracks (each line's
    /// points, after how many each has)
    #[wasm_bindgen(method, js_name = restAt)]
    pub fn rest_at(this: &Site, n: u32) -> Vec<f32>;
    #[wasm_bindgen(method, js_name = restIdx)]
    pub fn rest_idx(this: &Site, n: u32) -> Vec<u32>;
    #[wasm_bindgen(method, js_name = cracksOf)]
    pub fn cracks_of(this: &Site, n: u32) -> Vec<f32>;
    /// span n's pieces: how many, then each one's mass, middle (3), corners, indices, its own faces' indices, its convex
    /// parts and each part's corners; then the corners (positions, normals, parts) and the indices, one after another
    #[wasm_bindgen(method, js_name = bodiesOf)]
    pub fn bodies_of(this: &Site, n: u32) -> Vec<f64>;
    #[wasm_bindgen(method, js_name = bodiesAt)]
    pub fn bodies_at(this: &Site, n: u32) -> Vec<f32>;
    #[wasm_bindgen(method, js_name = bodiesIdx)]
    pub fn bodies_idx(this: &Site, n: u32) -> Vec<u32>;
    #[wasm_bindgen(method, js_name = rubbleOf)]
    pub fn rubble_of(this: &Site, n: u32) -> Vec<f32>;
}

/// what a line stands on and what is cut out of it
#[derive(Default)]
pub(crate) struct Ground {
    pub site: Option<Site>,
    cuts: bool,
    land: Option<TerrainRef>,
    fore: Option<Rc<Forecourts>>,
    /// a line laid with its own foot heights (WallLine zs: on an embankment or a structure a landmark's model draws): its
    /// points and heights
    zl: Vec<[f64; 3]>,
    test: Option<fn(f64, f64) -> f64>,
}
impl Ground {
    #[cfg(test)]
    pub fn test(f: fn(f64, f64) -> f64) -> Ground { Ground { test: Some(f), ..Default::default() } }
    pub fn at(&self, x: f64, y: f64) -> f64 {
        if !self.zl.is_empty() { return self.along(x, y); }
        if let Some(t) = &self.land { return t.borrow().height_at(x, y); }
        match (&self.site, self.test) { (Some(s), _) => s.height_at(x, y), (_, Some(f)) => f(x, y), _ => 0.0 }
    }
    pub fn cut(&self, x: f64, y: f64) -> bool {
        if self.fore.as_ref().is_some_and(|f| f.cut(x, y)) { return true; }
        match &self.site { Some(s) if self.cuts => s.cut(x, y), _ => false }
    }
    /// its own heights, by the nearest point of its line
    fn along(&self, x: f64, y: f64) -> f64 {
        let (mut bd, mut bz) = (f64::INFINITY, self.zl[0][2]);
        for w in self.zl.windows(2) {
            let (a, b) = (w[0], w[1]);
            let (ex, ey) = (b[0] - a[0], b[1] - a[1]);
            let l2 = ex * ex + ey * ey;
            let t = if l2 > 1e-9 { (((x - a[0]) * ex + (y - a[1]) * ey) / l2).clamp(0.0, 1.0) } else { 0.0 };
            let (dx, dy) = (a[0] + ex * t - x, a[1] + ey * t - y);
            let d = dx * dx + dy * dy;
            if d < bd { bd = d; bz = a[2] + (b[2] - a[2]) * t; }
        }
        bz
    }
}

/// JavaScript's Math.round
pub(crate) fn jround(x: f64) -> f64 {
    let r = x.ceil();
    if r - 0.5 > x { r - 1.0 } else { r }
}
/// JavaScript's Math.hypot (V8's: over the larger of the two), so a line is as long as the page says it is
pub(crate) fn hyp(a: f64, b: f64) -> f64 {
    let (a, b) = (a.abs(), b.abs());
    let m = a.max(b);
    if m == 0.0 { return 0.0; }
    let (p, q) = (a / m, b / m);
    (p * p + q * q).sqrt() * m
}

// wallStyles.ts WALL_MAT, WALL_FINISH, WIRE; typology.ts CLS
const PANEL: f64 = 0.0;
const RENDER: f64 = 1.0;
const BLOCK: f64 = 2.0;
const SHEET: f64 = 3.0;
const HOARDING: f64 = 4.0;
const BALUSTRADE: f64 = 5.0;
const RAILING: f64 = 6.0;
const STAGGERED: f64 = 7.0;
const OLD: f64 = 8.0;
const MEDIAN: f64 = 9.0;
const GUARDRAIL: f64 = 10.0;
const BARRIER: f64 = 11.0;
pub(crate) const F_ROUGH: u8 = 1;
const F_OLD: u8 = 2;
const F_GALV: u8 = 4;
const METAL: u8 = 3;
pub(crate) const FENCE: u8 = 10;
const HUT: u8 = 8;
const K_SQUARE: f64 = 0.0;
/// the railings' black, and the inside of broken sandcrete or concrete
const IRON: Rgb = [18, 18, 20];
pub(crate) const BROKEN: Rgb = [140, 135, 126];

/// the median barrier (wallStyles.ts MEDIAN): its height, foot, units, its mesh's posts, where its lower slope begins
pub(crate) const M_H: f64 = 0.81;
const M_FOOT: f64 = 0.6;
const M_UNIT: f64 = 3.8;
const M_POST: f64 = 2.75;
const M_TIP: f64 = 0.33;
const M_MESH: f64 = 0.1;
/// the mesh's wires (sRGB) and its posts (linear), rusted; a jersey's plain colour where its concrete is a mesh of its own
const RUST: Rgb = [96, 62, 40];
const RUST_LIN: Rgb = [30, 12, 5];
const KPLAIN: Rgb = [84, 82, 76];
const KTINT: Rgb = [214, 212, 206];

/// the steel guard rail (wallStyles.ts GUARD)
const G_DEPTH: f64 = 0.31;
const G_RIDGE: f64 = 0.083;
const G_BLOCK: f64 = 0.15;
const G_POST_W: f64 = 0.15;
const G_POST_T: f64 = 0.1;
const G_POST: f64 = 2.0;
const G_UNIT: f64 = 4.0;
const G_FLARE: f64 = 0.4;
const G_W: [[f64; 2]; 10] = [[0.0, 0.0], [0.014, 0.022], [0.083, 0.072], [0.083, 0.108], [0.03, 0.142], [0.03, 0.168], [0.083, 0.202], [0.083, 0.238], [0.014, 0.288], [0.0, 0.31]];

/// the metal barrier (wallStyles.ts BARRIER)
const B_POST: f64 = 2.4;
const B_POST_W: f64 = 0.05;
const B_RAIL: f64 = 0.04;
const B_SECOND: f64 = 0.16;
const B_BOTTOM: f64 = 0.12;
const B_BAR: f64 = 0.016;
const B_EVERY: f64 = 0.13;
/// the low wall under one: faded cream render (linear, as the walls' colours are)
const LOW_WALL: [u8; 3] = [176, 130, 82];

/// the balustrade's proportions, as shares of its height (to the top of the rail; 1 m as drawn): the plinth's top, the
/// rail's underside; its piers' spacing and width, the balusters' spacing (m) and their profile (over their own height: a
/// foot, a belly low down, a neck, a head)
const L_PLINTH: f64 = 0.2;
const L_RAIL: f64 = 0.86;
const L_BAY: f64 = 2.6;
const L_PIER: f64 = 0.36;
const L_EVERY: f64 = 0.26;
const L_T: f64 = 0.3;
const L_PROFILE: [[f64; 2]; 6] = [[0.0, 0.055], [0.1, 0.04], [0.34, 0.072], [0.66, 0.032], [0.86, 0.05], [1.0, 0.055]];
/// the railing's: its base wall's top, the railings' arched top (at the piers, at the middle of a bay), the piers' cap;
/// spacing and width of the piers, the bars' spacing (m)
const R_BASE: f64 = 0.27;
const R_ENDS: f64 = 0.72;
const R_MID: f64 = 0.84;
const R_CAP: f64 = 0.9;
const R_BAY: f64 = 3.0;
const R_PIER: f64 = 0.46;
const R_EVERY: f64 = 0.12;

/// the staggered wall's panels: length (m)
const STAGGER: f64 = 1.9;
/// a stub shorter than this (m) left beside a footbridge's way up is not kept
const STUB: f64 = 2.5;

/// a wall's options (wallStyles.ts WallOpts)
#[derive(Clone, Default)]
pub(crate) struct Opts {
    piers: bool, pier_w: f64, pier_d: f64, pier_every: f64, pub spikes: bool, stagger: f64, faces: f64, taper_a: f64, taper_b: f64,
    plinth: f64, rails: bool, gate: f64, gate_at: Option<P2>, barb: f64, lean: f64, gap: f64, every: f64, rust: f64,
}

/// a wall to build: its line, look and seeds
#[derive(Clone, Default)]
struct Row {
    px: Vec<P2>, mat: f64, hgt: f64, c: Rgb, cls: u8, seed: u8, hash: u8, o: Opts,
    /// drawn or changed in the editor: no footbridge's way cuts it
    own: bool,
    /// its own foot heights: where in `zs` its whole line is
    zl: Option<(usize, usize)>,
    /// a jersey barrier's look (src/surface/look.ts packConcrete), and the tint of its paint
    conc: Option<([u8; 12], Rgb)>,
}

/// the barriers' concrete (ChunkMesh.conc), a mesh of its own: every face its own four corners
#[derive(Default)]
struct Conc { p: Vec<f32>, c: Vec<u8>, a: Vec<u8>, b: Vec<u8>, d: Vec<u8>, h: Vec<u16>, u: Vec<f32>, i: Vec<u32> }

/// a run between heights at its two ends, `t` thick: a rail, a plinth (its ends meet a pier or another)
struct Rail { a: P2, b: P2, ga: f64, gb: f64, h: [f64; 4], t: f64, c: Rgb }
/// a box along t centred on p, `la` by `wa`, from yb up to yt at its start and yt1 at its end
pub(crate) struct Prism { pub p: P2, pub t: P2, pub la: f64, pub wa: f64, pub g: f64, pub yb: f64, pub yt: f64, pub yt1: f64, pub u0: f64, pub c: Rgb }

#[derive(Clone, Copy)]
struct Station { x: f64, y: f64, nx: f64, ny: f64, tx: f64, ty: f64, m: f64, d: f64 }

/// numbers a row (src/gen/walls.ts): its line's kind (0 its points in `pts`, 1 in the pack's corners, 2 drawn: clipped to
/// the chunk), first point and count; type, height, colour, class, seed, hash, whether his; its look's and tint's place
/// (-1 none); its heights' place (-1 none); its gaps' place and count; its options, seventeen
const ROW: usize = 33;

#[wasm_bindgen]
#[derive(Default)]
pub struct Walls {
    pub(crate) m: Fence,
    rows: Vec<Row>,
    zs: Vec<[f64; 3]>,
    k: Conc,
    spk: Vec<f32>,
    /// the barriers as collision records (BARRIER_REC each), the index ranges their drawn triangles take (the collision
    /// leaves those out: the records stand for them), and each wall's triangles and its material (start, end, type)
    brec: Vec<f32>,
    bar_tri: Vec<u32>,
    wall_tri: Vec<u32>,
    lines: u32,
    /// the look and tint of the barrier being built (none: in the walls' own mesh), and a fresh break's look
    look: Option<[u8; 12]>,
    fresh: [u8; 12],
    tint: Rgb,
    bends: Vec<f32>,
    pub(crate) damage: Vec<f32>,
    centre: P2,
    size: f64,
    near: (usize, f64, P2),
    spans_made: u32,
    pub(crate) broken: Vec<crate::crash::Pieces>,
    idx16: Vec<u16>,
    widx16: Vec<u16>,
    bounds: Vec<f32>,
    kbounds: Vec<f32>,
    sol: Vec<(Vec<f32>, Vec<u32>, Vec<u8>)>,
    /// the ground the walls stand on (none: the page's), the forecourts, and whether this build leaves them open
    land: Option<TerrainRef>,
    fore: Rc<Forecourts>,
    open: bool,
}

fn rgb(v: f64) -> Rgb {
    let v = v as u32;
    [(v >> 16) as u8, (v >> 8) as u8, v as u8]
}
pub(crate) fn lighten(c: Rgb, k: f64) -> Rgb {
    c.map(|v| jround(v as f64 + (255.0 - v as f64) * k) as u8)
}
/// a wall colour (its bytes linear) as the wire panels take one (sRGB bytes), in one number
fn wire_of(c: Rgb) -> f64 {
    let s = c.map(|v| jround(255.0 * (v as f64 / 255.0).powf(1.0 / 2.2)));
    s[0] * 65536.0 + s[1] * 256.0 + s[2]
}

#[wasm_bindgen]
impl Walls {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Walls { Walls::default() }

    /// the ground the walls stand on from here on, and the page's own again
    pub fn stand_on(&mut self, t: &GroundTerrain) { self.land = Some(t.inner()); }
    pub fn stand_off(&mut self) { self.land = None; }
    /// the landmarks' forecourts through the city (west, south, east, north each), once
    pub fn forecourts(&mut self, r: &[f64]) { self.m.g.fore = None; if let Some(f) = Rc::get_mut(&mut self.fore) { f.set(r); } }
    /// whether this chunk's walls leave them open, and the fuel stations near it
    pub fn leave_open(&mut self, on: bool, stations: &[f64]) {
        self.open = on;
        self.m.g.fore = None;
        if let Some(f) = Rc::get_mut(&mut self.fore) { f.set_stations(if on { stations } else { &[] }); }
    }
    pub fn forecourt_at(&self, x: f64, y: f64) -> bool { self.open && self.fore.cut(x, y) }

    /// a chunk begun: its middle and size (m); for the M0 program (`plain`), the wire panels made, a fresh break's look
    pub fn begin(&mut self, ox: f64, oy: f64, size: f64, plain: bool, wires: bool, fresh: &[u8]) {
        self.m.clear();
        self.rows.clear();
        self.zs.clear();
        self.k.p.clear(); self.k.c.clear(); self.k.a.clear(); self.k.b.clear(); self.k.d.clear(); self.k.h.clear(); self.k.u.clear(); self.k.i.clear();
        self.spk.clear();
        self.brec.clear();
        self.bar_tri.clear();
        self.wall_tri.clear();
        self.broken.clear();
        self.sol.clear();
        self.lines = 0;
        self.spans_made = 0;
        self.look = None;
        self.tint = KTINT;
        self.fresh = if fresh.len() == 12 { fresh.try_into().unwrap() } else { [0; 12] };
        (self.centre, self.size) = ([ox, oy], size);
        self.m.s = crate::fence::Spec { plain, wires, typ: HUT, ..Default::default() };
    }

    /// the walls to build, in order (ROW numbers each): `pts` x, y in turn; `verts` the pack's corners, `quant` m a step
    /// from the chunk's middle; `zs` a height for each point of the lines that have their own; `looks` 12 bytes each
    #[allow(clippy::too_many_arguments)]
    pub fn load(&mut self, rows: &[f64], pts: &[f64], verts: &[i32], quant: f64, zs: &[f64], gaps: &[f64], looks: &[u8]) {
        let [ox, oy] = self.centre;
        let half = self.size / 2.0;
        let r = [ox - half, oy - half, ox + half, oy + half];
        const ALL: [f64; 4] = [f64::NEG_INFINITY, f64::NEG_INFINITY, f64::INFINITY, f64::INFINITY];
        for q in rows.chunks_exact(ROW) {
            let (from, n) = (q[1] as usize * 2, q[2] as usize * 2);
            let px: Vec<P2> = if q[0] == 1.0 { verts[from..from + n].chunks_exact(2).map(|p| [ox + p[0] as f64 * quant, oy + p[1] as f64 * quant]).collect() }
                else { pts[from..from + n].chunks_exact(2).map(|p| [p[0], p[1]]).collect() };
            let o = &q[16..];
            let mat = q[3];
            let gate_at = (mat == CHAIN && o[11] > 0.0).then(|| {
                let p = point_along(px.as_flattened(), o[12]);
                [p[0], p[1]]
            });
            let opts = Opts {
                piers: o[0] > 0.0, pier_w: o[1], pier_d: o[2], pier_every: o[3], spikes: o[4] > 0.0, stagger: o[5], faces: o[6], taper_a: o[7], taper_b: o[8],
                plinth: o[9], rails: o[10] > 0.0, gate: if gate_at.is_some() { o[11] } else { 0.0 }, gate_at, barb: o[13], lean: o[14] * std::f64::consts::PI / 180.0, gap: o[15], every: o[16], rust: q[15],
            };
            let zl = (q[12] >= 0.0).then(|| {
                let at = self.zs.len();
                let z = q[12] as usize;
                self.zs.extend(px.iter().zip(&zs[z..]).map(|(p, h)| [p[0], p[1], *h]));
                (at, at + px.len())
            });
            let row = Row {
                px: vec![], mat, hgt: q[4], c: rgb(q[5]), cls: q[6] as u8, seed: q[7] as u8, hash: q[8] as u8, o: opts, own: q[9] > 0.0, zl,
                conc: (q[10] >= 0.0).then(|| { let k = q[10] as usize * 12; (looks[k..k + 12].try_into().unwrap(), if q[11] >= 0.0 { rgb(q[11]) } else { KTINT }) }),
            };
            if q[0] < 2.0 { self.rows.push(Row { px, ..row }); continue; }
            // a drawn wall: its part here (a fence round something small is built whole by the chunk of its first point: cut
            // at the chunk's edge it had a post twice there, and a gate on the edge none)
            let whole = (mat == CHAIN || mat == WELDED) && reach(&px) < 60.0;
            if whole && !(px[0][0] >= r[0] && px[0][0] < r[2] && px[0][1] >= r[1] && px[0][1] < r[3]) { continue; }
            let g = q[13] as usize;
            for p in clip(&px, if whole { ALL } else { r }, &gaps[g..g + q[14] as usize]) { self.rows.push(Row { px: p, ..row.clone() }); }
        }
    }

    /// the wall segment nearest (x, y) within `r` m: its row, or -1 (its direction and the point on it: near_*)
    pub fn near(&mut self, x: f64, y: f64, r: f64) -> i32 {
        let (mut bd, mut wall) = (r, -1);
        for (w, row) in self.rows.iter().enumerate() {
            for s in row.px.windows(2) {
                let (a, ex, ey) = (s[0], s[1][0] - s[0][0], s[1][1] - s[0][1]);
                let l2 = ex * ex + ey * ey;
                if l2 < 1e-4 { continue; }
                let t = (((x - a[0]) * ex + (y - a[1]) * ey) / l2).clamp(0.0, 1.0);
                let q = [a[0] + ex * t, a[1] + ey * t];
                let d = hyp(q[0] - x, q[1] - y);
                if d < bd { bd = d; wall = w as i32; self.near = (w, ey.atan2(ex), q); }
            }
        }
        wall
    }
    pub fn near_dir(&self) -> f64 { self.near.1 }
    pub fn near_x(&self) -> f64 { self.near.2[0] }
    pub fn near_y(&self) -> f64 { self.near.2[1] }
    /// ... and its colour (0xrrggbb)
    pub fn near_colour(&self) -> u32 {
        let c = self.rows[self.near.0].c;
        (c[0] as u32) << 16 | (c[1] as u32) << 8 | c[2] as u32
    }
    /// a gap walled up, in the look of the wall last found near
    pub fn fill(&mut self, ax: f64, ay: f64, bx: f64, by: f64) {
        let l = &self.rows[self.near.0];
        let row = Row { px: vec![[ax, ay], [bx, by]], mat: l.mat, hgt: l.hgt, c: l.c, cls: l.cls, seed: l.seed, hash: l.hash, o: Opts { piers: false, ..l.o.clone() }, ..Default::default() };
        self.rows.push(row);
    }

    /// every wall built, without the stretches its gates stand in (`cuts`: each gate's middle, its direction along the
    /// wall, half its opening) and, but for his own, where a footbridge's way comes down (`ways`: a line and half its
    /// width); `bends`, `damage`: the session's crashes (walls.ts BEND_REC, wallDamage.ts DMG_REC)
    pub fn build(&mut self, site: Site, cut: bool, cuts: &[f64], ways: &[f64], bends: &[f32], damage: &[f32]) {
        self.m.g = Ground { site: Some(site), cuts: cut, land: self.land.clone(), fore: self.open.then(|| self.fore.clone()), ..Default::default() };
        self.bends = bends.to_vec();
        self.damage = damage.to_vec();
        for l in std::mem::take(&mut self.rows) {
            for piece in cut_line(&l.px, cuts, if l.own { &[] } else { ways }) {
                let i0 = self.m.idx.len() as u32;
                self.m.g.zl.clear();
                if let Some((a, b)) = l.zl { self.m.g.zl.extend_from_slice(&self.zs[a..b]); }
                (self.look, self.tint) = match l.conc { Some((k, t)) => (Some(k), t), None => (None, KTINT) };
                // (what a crash leaves of a unit stays in the walls' mesh, with the cracks: the concrete's plain colour there)
                let c = if self.look.is_some() { KPLAIN } else { l.c };
                let s = &mut self.m.s;
                (s.mat, s.h, s.c, s.cls, s.seed, s.hash, s.fin_h) = (l.mat, l.hgt, c, l.cls, l.seed, l.hash, 0);
                self.wall_line(&piece, &l.o, false);
                self.look = None;
                let i1 = self.m.idx.len() as u32;
                if l.mat != MEDIAN && l.mat != GUARDRAIL && i1 > i0 { self.wall_tri.extend([i0, i1, l.mat as u32]); }
            }
        }
        self.m.g.zl.clear();
    }

    /// the gates' piers and, without the models (`kit`: Quality.gates), their leaves, eighteen numbers a gate: x, y, its
    /// direction along the wall (x, y), the way across its opening (x, y), width, height, its paint and its piers'
    /// colour, whether it has piers, lamps, its seed, the side of a door beside it, then its piers' places in `piers`
    /// (first, count), and for the door's leaf its width and place; answers the ground at each
    pub fn gates(&mut self, recs: &[f64], piers: &[f64], kit: bool) -> Vec<f64> {
        let mut out = vec![];
        for g in recs.chunks_exact(18) {
            let (p, t, e, w, h, c, pier) = ([g[0], g[1]], [g[2], g[3]], [g[4], g[5]], g[6], g[7], rgb(g[8]), rgb(g[9]));
            let own = &piers[g[14] as usize..(g[14] + g[15]) as usize];
            let ground = self.m.g.at(p[0], p[1]);
            out.push(ground);
            (self.m.s.seed, self.m.s.hash, self.m.s.cls) = (g[12] as u8, g[12] as u8, FENCE);
            self.lines += 1;
            if kit {
                if g[10] == 0.0 { continue; }
                for o in own {
                    let q = [p[0] + e[0] * o, p[1] + e[1] * o];
                    let (gp, top, cap) = (self.m.g.at(q[0], q[1]), h + 0.25, lighten(pier, 0.06));
                    self.m.cuboid(q, t, 0.48, 0.48, gp, -0.2, 0.22, lighten(pier, 0.04));
                    self.m.cuboid(q, t, 0.4, 0.4, gp, 0.22, top, pier);
                    self.m.cuboid(q, t, 0.43, 0.43, gp, top - 0.21, top - 0.16, pier);
                    self.m.cuboid(q, t, 0.5, 0.5, gp, top, top + 0.07, cap);
                    if g[11] == 0.0 { self.pyramid(q, t, 0.46, gp, top + 0.07, top + 0.2, cap); }
                }
                continue;
            }
            self.m.s.cls = METAL;
            self.m.cuboid(p, t, (w - 0.3).max(0.8), 0.07, ground, 0.05, h, c);
            // (a door beside it: its leaf between the second and third piers)
            if g[13] != 0.0 { self.m.cuboid([p[0] + e[0] * g[17], p[1] + e[1] * g[17]], t, g[16], 0.07, ground, 0.05, h, c); }
            self.m.s.cls = FENCE;
            if g[10] != 0.0 { for o in own { self.m.cuboid([p[0] + e[0] * o, p[1] + e[1] * o], t, 0.4, 0.4, ground, -0.2, h + 0.25, pier); } }
        }
        out
    }

    /// how many walls and gates were built
    pub fn count(&self) -> u32 { self.lines }

    /// where each array of the mesh lies and how long it is (a pointer and a count each; they hold until the next call):
    /// positions, uvs, colours, aStyle, aWall, the triangles (16 bits each where they fit: under 65,536 corners), the box,
    /// spike runs, wire panels, their triangles (the same), and the concrete's positions, colours, three looks, heights,
    /// places, triangles and box
    pub fn spans(&mut self) -> Vec<u32> {
        fn at<T>(v: &[T]) -> [u32; 2] { [v.as_ptr() as usize as u32, v.len() as u32] }
        fn small(from: &[u32], verts: usize, to: &mut Vec<u16>) -> bool {
            to.clear();
            if verts < 65536 { to.extend(from.iter().map(|i| *i as u16)); }
            verts < 65536
        }
        let (i, w) = (small(&self.m.idx, self.m.pos.len() / 3, &mut self.idx16), small(&self.m.widx, self.m.wv.len() / 7, &mut self.widx16));
        self.bounds = bounds(&self.m.pos);
        self.kbounds = bounds(&self.k.p);
        let (m, k) = (&self.m, &self.k);
        [at(&m.pos), at(&m.uv), at(&m.col), at(&m.sty), at(&m.wal), if i { at(&self.idx16) } else { at(&m.idx) }, at(&self.bounds), at(&self.spk), at(&m.wv),
            if w { at(&self.widx16) } else { at(&m.widx) },
            at(&k.p), at(&k.c), at(&k.a), at(&k.b), at(&k.d), at(&k.h), at(&k.u), at(&k.i), at(&self.kbounds)].concat()
    }

    /// the walls built as the game's collision: every triangle but the barriers' (their records stand for them), each with
    /// its wall's material (255 a gate), and the mesh fences' panels (two triangles each, of their fence's type: their
    /// wires are drawn on some presets only), about the chunk's middle (east, north, height), in pieces: binned by their
    /// middles into squares of the chunk, halved until each has few enough (src/gen/collide.ts PIECE); answers how many
    pub fn solids(&mut self) -> u32 {
        const PIECE: usize = 1500;
        let ([ox, oy], half, m) = (self.centre, self.size / 2.0, &self.m);
        let mut v: Vec<P3> = Vec::with_capacity(m.pos.len() / 3 + m.fcol.len() / 2);
        v.extend(m.pos.chunks_exact(3).map(|p| [p[0] as f64 - ox, -(p[2] as f64) - oy, p[1] as f64]));
        let (mut t, mut mats): (Vec<[u32; 3]>, Vec<u8>) = (Vec::with_capacity(m.idx.len() / 3), vec![]);
        let (mut r, mut w) = (0, 0);
        let (skip, mt) = (&self.bar_tri, &self.wall_tri);
        for (n, q) in m.idx.chunks_exact(3).enumerate() {
            let k = n as u32 * 3;
            while r + 1 < skip.len() && k >= skip[r + 1] { r += 2; }
            if r + 1 < skip.len() && k >= skip[r] { continue; }
            t.push([q[0], q[1], q[2]]);
            while w + 2 < mt.len() && k >= mt[w + 1] { w += 3; }
            mats.push(if w + 2 < mt.len() && k >= mt[w] && k < mt[w + 1] { mt[w + 2] as u8 } else { 255 });
        }
        for f in m.fcol.chunks_exact(8) {
            let f: [f64; 8] = std::array::from_fn(|k| f[k] as f64);
            let (a, b, n) = ([f[0] - ox, f[1] - oy], [f[3] - ox, f[4] - oy], v.len() as u32);
            v.extend([[a[0], a[1], f[2]], [b[0], b[1], f[5]], [b[0], b[1], f[5] + f[6]], [a[0], a[1], f[2] + f[6]]]);
            t.extend([[n, n + 1, n + 2], [n, n + 2, n + 3]]);
            mats.extend([f[7] as u8; 2]);
        }
        self.sol.clear();
        if t.is_empty() { return 0; }
        let mut bins = 1usize;
        while t.len() as f64 / (bins * bins) as f64 > PIECE as f64 && bins < 8 { bins *= 2; }
        let size = 2.0 * half / bins as f64;
        let bin: Vec<u8> = t.iter().map(|q| {
            let [a, b, c] = q.map(|i| v[i as usize]);
            let (e, n) = ((a[0] + b[0] + c[0]) / 3.0, (a[1] + b[1] + c[1]) / 3.0);
            let at = |x: f64| accra_ground::small::clamp((x / size).floor(), 0.0, bins as f64 - 1.0) as usize;
            (at(half - n) * bins + at(e + half)) as u8
        }).collect();
        // (the triangles by square, in their order: one pass to count, one to place)
        let mut from = vec![0usize; bins * bins + 1];
        for b in &bin { from[*b as usize + 1] += 1; }
        for k in 0..bins * bins { from[k + 1] += from[k]; }
        let (mut at, mut by) = (from.clone(), vec![0u32; t.len()]);
        for (n, b) in bin.iter().enumerate() { let k = &mut at[*b as usize]; by[*k] = n as u32; *k += 1; }
        // (each piece's corners in the order its triangles first use them: `place` a corner's place in the piece that
        // last used it, told by `last`)
        let (mut place, mut last) = (vec![0u32; v.len()], vec![u32::MAX; v.len()]);
        for b in 0..bins * bins {
            let own = &by[from[b]..from[b + 1]];
            if own.is_empty() { continue; }
            let (mut pv, mut pi): (Vec<f32>, Vec<u32>) = (Vec::with_capacity(own.len() * 6), Vec::with_capacity(own.len() * 3));
            for &n in own {
                for j in t[n as usize] {
                    let j = j as usize;
                    if last[j] != b as u32 {
                        (last[j], place[j]) = (b as u32, pv.len() as u32 / 3);
                        pv.extend(v[j].map(|x| x as f32));
                    }
                    pi.push(place[j]);
                }
            }
            self.sol.push((pv, pi, if mt.is_empty() { vec![] } else { own.iter().map(|n| mats[*n as usize]).collect() }));
        }
        self.sol.len() as u32
    }
    /// a piece's corners, triangles and materials (none: no wall has one)
    pub fn solid_v(&self, n: usize) -> Vec<f32> { self.sol[n].0.clone() }
    pub fn solid_i(&self, n: usize) -> Vec<u32> { self.sol[n].1.clone() }
    pub fn solid_m(&self, n: usize) -> Vec<u8> { self.sol[n].2.clone() }

    /// the median barriers and guard rails as pieces of their own, each its own collider a crash can move (wasm/accra-phys
    /// lib.rs jersey_hit, rail_hit), PRIM_REC numbers each: a jersey unit as its section swept along it (its foot on the
    /// ground, its top, its mesh in the variant), a rail's span post to post as a capsule lying along it at its beams (as
    /// deep as the rail, both faces or the one, its top at the beams' top)
    pub fn barrier_prims(&self) -> Vec<f64> {
        const DEEP: f64 = G_POST_W / 2.0 + G_BLOCK + G_RIDGE;
        let ([ox, oy], mut out) = (self.centre, vec![]);
        for b in self.brec.chunks_exact(8) {
            let [k, x, y, g, half, dir, top, e]: [f64; 8] = std::array::from_fn(|k| b[k] as f64);
            let (x, y) = (x - ox, y - oy);
            // (heading clockwise from north, as the furniture's; yaw as statics.rs turns a box)
            let hd = std::f64::consts::FRAC_PI_2 - dir;
            if k == 0.0 { out.extend([6.0, x, y, g, half, top, e, dir, P_JERSEY, (e > 0.0) as u8 as f64, hd, 0.0, 0.0, 0.0]); continue; }
            // (a capsule as deep as the rail, its top at the beam's, straight from post to post, its round ends in the spans
            // beside it: with the ends meeting at the post a car's corner caught in the notch between them and stopped dead)
            let r = if e == 0.0 { DEEP * 2.0 } else { DEEP + 0.075 } / 2.0;
            out.extend([7.0, x, y, g + top - r, half.max(0.05), r, 0.0, dir, P_RAIL, e, hd, 0.0, 0.0, 0.0]);
        }
        out
    }

    /// the pieces a crash's fracture threw, once (FracturePieces): how many; each one's serial, what it is, and its arrays
    pub fn pieces(&self) -> u32 { self.broken.len() as u32 }
    pub fn pieces_serial(&self, n: usize) -> f64 { self.broken[n].serial }
    pub fn pieces_what(&self, n: usize) -> f64 { self.broken[n].what }
    /// 0 the bodies, 1 positions, 2 normals, 3 the rubble
    pub fn pieces_f(&self, n: usize, k: usize) -> Vec<f32> { let b = &self.broken[n]; [&b.bodies, &b.pos, &b.nrm, &b.rubble][k].clone() }
    pub fn pieces_col(&self, n: usize) -> Vec<u8> { self.broken[n].col.clone() }
    /// 0 the triangles, 1 where each body's begin
    pub fn pieces_u(&self, n: usize, k: usize) -> Vec<u32> { let b = &self.broken[n]; [&b.idx, &b.at][k].clone() }
}

/// the game's kinds of a jersey unit and a guard rail's span (src/game/shared.ts JERSEY, RAIL)
const P_JERSEY: f64 = 202.0;
const P_RAIL: f64 = 203.0;

/// the module's memory, for the arrays `spans` points at
#[wasm_bindgen]
pub fn wasm_memory() -> JsValue { wasm_bindgen::memory() }

fn bounds(p: &[f32]) -> Vec<f32> {
    let (mut lo, mut hi) = ([f32::INFINITY; 3], [f32::NEG_INFINITY; 3]);
    for q in p.chunks_exact(3) { for k in 0..3 { lo[k] = lo[k].min(q[k]); hi[k] = hi[k].max(q[k]); } }
    [lo, hi].concat()
}
/// the longer side of a line's box (m)
fn reach(p: &[P2]) -> f64 {
    let f = |k: usize| p.iter().fold(f64::NEG_INFINITY, |m, q| m.max(q[k])) - p.iter().fold(f64::INFINITY, |m, q| m.min(q[k]));
    f(0).max(f(1))
}

/// the parts of a line inside a rect (src/gen/clip.ts clipLine: Liang-Barsky on each segment, joined while they run on),
/// each part between its gaps on its own
fn clip(p: &[P2], r: [f64; 4], gaps: &[f64]) -> Vec<Vec<P2>> {
    if p.len() < 2 { return vec![]; }
    if !gaps.is_empty() {
        let (mut out, mut from) = (vec![], 0);
        for k in gaps.iter().map(|g| *g as usize) {
            if k < from || k >= p.len() - 1 { continue; }
            if k > from { out.extend(clip(&p[from..=k], r, &[])); }
            from = k + 1;
        }
        if p.len() - 1 > from { out.extend(clip(&p[from..], r, &[])); }
        return out;
    }
    if p.iter().all(|q| !(q[0] < r[0] || q[0] > r[2] || q[1] < r[1] || q[1] > r[3])) { return vec![p.to_vec()]; }
    let (mut out, mut cur): (Vec<Vec<P2>>, Vec<P2>) = (vec![], vec![]);
    for w in p.windows(2) {
        let (a, dx, dy) = (w[0], w[1][0] - w[0][0], w[1][1] - w[0][1]);
        let (mut t0, mut t1) = (0.0, 1.0);
        let mut edge = |p: f64, q: f64| -> bool {
            if p.abs() < 1e-12 { return q >= 0.0; }
            let t = q / p;
            if p < 0.0 { if t > t1 { return false; } if t > t0 { t0 = t; } } else { if t < t0 { return false; } if t < t1 { t1 = t; } }
            true
        };
        let keep = edge(-dx, a[0] - r[0]) && edge(dx, r[2] - a[0]) && edge(-dy, a[1] - r[1]) && edge(dy, r[3] - a[1]) && t1 - t0 > 1e-9;
        if !keep { if !cur.is_empty() { out.push(std::mem::take(&mut cur)); } continue; }
        if cur.is_empty() || t0 > 1e-9 {
            if !cur.is_empty() { out.push(std::mem::take(&mut cur)); }
            cur.push([a[0] + dx * t0, a[1] + dy * t0]);
        }
        cur.push([a[0] + dx * t1, a[1] + dy * t1]);
        if t1 < 1.0 - 1e-9 { out.push(std::mem::take(&mut cur)); }
    }
    if !cur.is_empty() { out.push(cur); }
    out.retain(|p| p.len() >= 2);
    out
}

/// the part of a segment a clear way takes (src/gen/footbridgeClear.ts clearSpan), as fractions along it
fn clear_span(w: &[f64], a: P2, b: P2) -> Option<[f64; 2]> {
    let (dx, dy) = (w[2] - w[0], w[3] - w[1]);
    let l = match hyp(dx, dy) { 0.0 => 1.0, l => l };
    let (ux, uy) = (dx / l, dy / l);
    let (mut t0, mut t1) = (0.0f64, 1.0f64);
    let mut clip = |a: f64, b: f64, lo: f64, hi: f64| -> bool {
        let d = b - a;
        if d.abs() < 1e-6 { return a > lo && a < hi; }
        let (p, q) = ((lo - a) / d, (hi - a) / d);
        t0 = t0.max(p.min(q));
        t1 = t1.min(p.max(q));
        t1 > t0
    };
    let along = |p: P2| (p[0] - w[0]) * ux + (p[1] - w[1]) * uy;
    let across = |p: P2| (p[0] - w[0]) * -uy + (p[1] - w[1]) * ux;
    (clip(along(a), along(b), 0.0, l) && clip(across(a), across(b), -w[4], w[4])).then_some([t0, t1])
}

/// a wall's line with the stretches the gates stand in taken out: the pieces left. A gate (its middle, its direction along
/// the wall, half its width) cuts a segment running within 30 degrees of its own direction, within 0.6 m of its middle
/// line. `ways`: the footbridges' stairs and ramps that come down here, a stub under STUB m left beside one not kept
pub(crate) fn cut_line(p: &[P2], cuts: &[f64], ways: &[f64]) -> Vec<Vec<P2>> {
    if cuts.is_empty() && ways.is_empty() { return vec![p.to_vec()]; }
    let (mut out, mut cur, mut way): (Vec<Vec<P2>>, Vec<P2>, bool) = (vec![], vec![p[0]], false);
    let flush = |cur: &mut Vec<P2>, out: &mut Vec<Vec<P2>>| { if cur.len() >= 2 { out.push(std::mem::take(cur)); } cur.clear(); };
    let mut gone: Vec<[f64; 2]> = vec![];
    for w in p.windows(2) {
        let (a, b) = (w[0], w[1]);
        let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
        let len = hyp(dx, dy);
        gone.clear();
        if len > 0.01 {
            for c in cuts.chunks_exact(5) {
                let &[x, y, tx, ty, hw] = c else { continue };
                if ((dx * tx + dy * ty) / len).abs() < 0.866 { continue; }
                let (ua, ub) = ((a[0] - x) * tx + (a[1] - y) * ty, (b[0] - x) * tx + (b[1] - y) * ty);
                let (va, vb) = ((a[0] - x) * -ty + (a[1] - y) * tx, (b[0] - x) * -ty + (b[1] - y) * tx);
                if (ub - ua).abs() < 1e-6 { continue; }
                let (mut t0, mut t1) = ((-hw - ua) / (ub - ua), (hw - ua) / (ub - ua));
                if t0 > t1 { (t0, t1) = (t1, t0); }
                (t0, t1) = (t0.max(0.0), t1.min(1.0));
                if t1 <= t0 { continue; }
                if (va + (vb - va) * ((t0 + t1) / 2.0)).abs() > 0.6 { continue; }
                gone.push([t0, t1]);
            }
            for c in ways.chunks_exact(5) { if let Some(g) = clear_span(c, a, b) { gone.push(g); way = true; } }
        }
        accra_ground::small::sort(&mut gone, |p, q| p[0].total_cmp(&q[0]).is_lt());
        let mut t = 0.0;
        for &[g0, g1] in &gone {
            if g1 <= t { continue; }
            if g0 > t { cur.push([a[0] + dx * g0, a[1] + dy * g0]); }
            flush(&mut cur, &mut out);
            t = g1;
            cur.push([a[0] + dx * t, a[1] + dy * t]);
        }
        if t < 1.0 { cur.push(b); }
    }
    flush(&mut cur, &mut out);
    if way { out.retain(|p| p.windows(2).fold(0.0, |l, w| l + hyp(w[1][0] - w[0][0], w[1][1] - w[0][1])) >= STUB); }
    out
}

impl Walls {
    // ---------------------------------------------------------------- the pieces
    /// a triangle a-b-c, wound so its normal faces `out`
    pub(crate) fn tri(&mut self, a: u32, b: u32, c: u32, out: P3) {
        let p = |i: u32, k: usize| self.m.pos[i as usize * 3 + k] as f64;
        let e = |i: u32| [p(i, 0) - p(a, 0), p(i, 1) - p(a, 1), p(i, 2) - p(a, 2)];
        let (e1, e2) = (e(b), e(c));
        let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        if n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0.0 { self.m.idx.extend([a, b, c]); } else { self.m.idx.extend([a, c, b]); }
    }
    /// a run that follows the slope from a to b: its sides, top and underside
    fn rail(&mut self, r: Rail) {
        let (a, b) = (r.a, r.b);
        let len = hyp(b[0] - a[0], b[1] - a[1]);
        if len < 0.01 { return; }
        let t = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
        let (nx, ny) = (-t[1] * r.t / 2.0, t[0] * r.t / 2.0);
        let [h0a, h1a, h0b, h1b] = r.h;
        let mut q = [0u32; 8];
        for (k, s) in [1.0, -1.0].into_iter().enumerate() {
            for (j, (p, g, h)) in [(a, r.ga, h0a), (a, r.ga, h1a), (b, r.gb, h0b), (b, r.gb, h1b)].into_iter().enumerate() {
                q[k * 4 + j] = self.m.vert(p[0] + nx * s, g + h, -(p[1] + ny * s), 0.0, h, r.c);
            }
        }
        let [a0l, a1l, b0l, b1l, a0r, a1r, b0r, b1r] = q;
        self.m.quad([a0l, b0l, b1l, a1l], [-t[1], 0.0, -t[0]]);
        self.m.quad([b0r, a0r, a1r, b1r], [t[1], 0.0, t[0]]);
        self.m.quad([a1l, b1l, b1r, a1r], [0.0, 1.0, 0.0]);
        self.m.quad([a0r, b0r, b0l, a0l], [0.0, -1.0, 0.0]);
    }
    /// a square pyramid (a pier's cap, a spear's point) on p, its base `w` wide at h0 over the ground g, its point at h1
    #[allow(clippy::too_many_arguments)]
    fn pyramid(&mut self, p: P2, t: P2, w: f64, g: f64, h0: f64, h1: f64, c: Rgb) {
        const CS: [[f64; 2]; 4] = [[1.0, 1.0], [1.0, -1.0], [-1.0, -1.0], [-1.0, 1.0]];
        let (n, hw) = ([-t[1], t[0]], w / 2.0);
        let top = self.m.vert(p[0], g + h1, -p[1], 0.0, h1, c);
        let cs = CS.map(|[a, b]| self.m.vert(p[0] + (t[0] * a + n[0] * b) * hw, g + h0, -(p[1] + (t[1] * a + n[1] * b) * hw), 0.0, h0, c));
        for k in 0..4 {
            let ([a, b], [a2, b2]) = (CS[k], CS[(k + 1) % 4]);
            self.tri(cs[k], cs[(k + 1) % 4], top, [t[0] * (a + a2) + n[0] * (b + b2), 0.5, -(t[1] * (a + a2) + n[1] * (b + b2))]);
        }
    }
    /// a box whose faces' u runs along it from u0 (the finishes' noise follows the wall), v the height over g: its four
    /// sides, its top (sloping from yt to yt1: a coping)
    fn prism(&mut self, q: Prism) {
        let (t, n, hl, hw) = (q.t, [-q.t[1], q.t[0]], q.la / 2.0, q.wa / 2.0);
        let at = |sa: f64, sb: f64| [q.p[0] + t[0] * sa * hl + n[0] * sb * hw, q.p[1] + t[1] * sa * hl + n[1] * sb * hw];
        let top = |sa: f64| if sa < 0.0 { q.yt } else { q.yt1 };
        for (a, b, a2, b2, ua, ub, o) in [(-1.0, 1.0, 1.0, 1.0, q.u0, q.u0 + q.la, [n[0], 0.0, -n[1]]), (1.0, -1.0, -1.0, -1.0, q.u0 + q.la, q.u0, [-n[0], 0.0, n[1]]),
            (1.0, 1.0, 1.0, -1.0, q.u0 + q.la, q.u0 + q.la + q.wa, [t[0], 0.0, -t[1]]), (-1.0, -1.0, -1.0, 1.0, q.u0 - q.wa, q.u0, [-t[0], 0.0, t[1]])] {
            let (p0, p1) = (at(a, b), at(a2, b2));
            let k = [self.m.vert(p0[0], q.yb, -p0[1], ua, q.yb - q.g, q.c), self.m.vert(p1[0], q.yb, -p1[1], ub, q.yb - q.g, q.c),
                self.m.vert(p1[0], top(a2), -p1[1], ub, top(a2) - q.g, q.c), self.m.vert(p0[0], top(a), -p0[1], ua, top(a) - q.g, q.c)];
            self.m.quad(k, o);
        }
        let k = [(-1.0, -1.0, q.u0), (1.0, -1.0, q.u0 + q.la), (1.0, 1.0, q.u0 + q.la), (-1.0, 1.0, q.u0)].map(|(sa, sb, u)| {
            let p = at(sa, sb);
            self.m.vert(p[0], top(sa), -p[1], u, top(sa) - q.g, q.c)
        });
        self.m.quad(k, [0.0, 1.0, 0.0]);
    }
    /// a corner of the barriers' concrete: where it is, its place on its face, its height over the ground, the top there
    #[allow(clippy::too_many_arguments)]
    fn kvert(&mut self, x: f64, y: f64, z: f64, u: f64, w: f64, v: f64, top: f64, c: Rgb, l: &[u8; 12]) -> u32 {
        let k = &mut self.k;
        k.p.extend([x as f32, y as f32, z as f32]);
        k.c.extend(c);
        k.a.extend(&l[..4]);
        k.b.extend(&l[4..8]);
        k.d.extend(&l[8..]);
        k.h.extend([v, top - v].map(|h| jround(h * 100.0).clamp(0.0, 65535.0) as u16));
        k.u.extend([u as f32, w as f32]);
        (k.p.len() / 3 - 1) as u32
    }
    fn kquad(&mut self, q: [u32; 4], out: P3) {
        let [a, b, c, d] = q;
        let p = |i: u32, k: usize| self.k.p[i as usize * 3 + k] as f64;
        let e = |i: u32| [p(i, 0) - p(a, 0), p(i, 1) - p(a, 1), p(i, 2) - p(a, 2)];
        let (e1, e2) = (e(b), e(c));
        let n = (e1[1] * e2[2] - e1[2] * e2[1]) * out[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * out[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * out[2];
        self.k.i.extend(if n >= 0.0 { [a, b, c, a, c, d] } else { [a, c, b, a, d, c] });
    }

    // ---------------------------------------------------------------- the types
    /// a wall along px: piers (where its type takes them) at both ends, at sharp corners and evenly between at its spacing;
    /// spikes along its top (runs for src/render/wallSpikes.ts). `whole`: what a crash took of it is out already
    fn wall_line(&mut self, px: &[P2], o: &Opts, whole: bool) {
        let mat = self.m.s.mat;
        // damaged by a crash (crash.rs): a sheet, a hoarding, a railing or the staggered panels broken through are gone over
        // the gap (cleanly); a plain wall is drawn with its damage below
        let dm = if !whole && !self.damage.is_empty() && mat != MEDIAN && mat != GUARDRAIL { self.damage_on(px, 0.0) } else { vec![] };
        if !dm.is_empty() && [BALUSTRADE, RAILING, BARRIER, CHAIN, WELDED, STAGGERED, SHEET, HOARDING].contains(&mat) {
            let gaps: Vec<f64> = dm.iter().filter(|d| d.level >= 3.0).flat_map(|d| [d.p[0], d.p[1], d.t[0], d.t[1], crate::crash::breach_half(d.kj)]).collect();
            for p in cut_line(px, &gaps, &[]) { self.wall_line(&p, o, true); }
            return;
        }
        match mat {
            BALUSTRADE | RAILING => self.pier_line(px),
            BARRIER => self.barrier_line(px, if o.plinth > 0.05 { o.plinth.clamp(0.25, 1.2) } else { 0.0 }),
            CHAIN | WELDED => {
                let s = &mut self.m.s;
                (s.wire, s.plinth, s.rails, s.gate, s.gate_at) = (wire_of(s.c), o.plinth, o.rails, o.gate, o.gate_at.unwrap_or([0.0; 2]));
                (s.rows, s.lean, s.gap, s.every, s.rust) = (o.barb as usize, o.lean, o.gap, o.every, o.rust);
                self.m.fence(px);
                self.m.s.rows = 0;
                self.lines += 1;
            }
            MEDIAN => self.median_line(px, o),
            GUARDRAIL => self.guard_line(px, o.faces),
            STAGGERED => self.staggered(px, o),
            _ => self.plain_line(px, o, dm),
        }
    }

    /// a wall of piers and what stands between them (the balustrade, the railing): a pier at every corner and end and at
    /// even bays between; each bay's infill follows the ground from pier to pier
    fn pier_line(&mut self, px: &[P2]) {
        let (bal, hgt, c, n) = (self.m.s.mat == BALUSTRADE, self.m.s.h, self.m.s.c, px.len());
        let h = if bal { hgt.max(0.6).min(2.0) } else { hgt.max(1.4).min(3.2) };
        let (bay, pw) = if bal { (L_BAY, L_PIER) } else { (R_BAY, R_PIER) };
        for s in 0..n - 1 {
            let (a, d) = (px[s], [px[s + 1][0] - px[s][0], px[s + 1][1] - px[s][1]]);
            let len = hyp(d[0], d[1]);
            if len < 0.05 { continue; }
            let (t, bays) = ([d[0] / len, d[1] / len], jround(len / bay).max(1.0) as usize);
            for b in 0..bays {
                let (f0, f1) = (b as f64 / bays as f64, (b + 1) as f64 / bays as f64);
                let (p0, p1) = ([a[0] + d[0] * f0, a[1] + d[1] * f0], [a[0] + d[0] * f1, a[1] + d[1] * f1]);
                self.pier(p0, t, bal, pw, h);
                if self.m.g.cut((p0[0] + p1[0]) / 2.0, (p0[1] + p1[1]) / 2.0) { continue; }
                // the infill between the piers' faces
                let q0 = [p0[0] + t[0] * pw / 2.0, p0[1] + t[1] * pw / 2.0];
                let q1 = [p1[0] - t[0] * pw / 2.0, p1[1] - t[1] * pw / 2.0];
                let (ga, gb, span) = (self.m.g.at(q0[0], q0[1]), self.m.g.at(q1[0], q1[1]), hyp(q1[0] - q0[0], q1[1] - q0[1]));
                if span < 0.05 { continue; }
                let at = |f: f64| [q0[0] + (q1[0] - q0[0]) * f, q0[1] + (q1[1] - q0[1]) * f];
                let run = |h0: f64, h1: f64, t: f64, c: Rgb| Rail { a: q0, b: q1, ga, gb, h: [h0, h1, h0, h1], t, c };
                if bal {
                    let (p, r) = (L_PLINTH * h, L_RAIL * h);
                    self.rail(run(-0.2, p, L_T, c));
                    self.rail(run(r, h, L_T - 0.02, c));
                    let (k, hb, fat) = (jround(span / L_EVERY).max(1.0) as usize, r - p, h.max(0.8).min(1.4));
                    let rings = L_PROFILE.map(|[v, w]| [v * hb, w * fat]);
                    for i in 0..k {
                        let f = (i as f64 + 0.5) / k as f64;
                        self.m.lathe(at(f), ga + (gb - ga) * f, p, &rings, c);
                    }
                    continue;
                }
                let top = R_BASE * h;
                self.rail(run(-0.2, top, 0.28, c));
                // the railings: a bottom rail, an arched top rail in six pieces, bars through it with spear points
                let (lo, end, mid) = (top + 0.06, R_ENDS * h, R_MID * h);
                let arch = |u: f64| end + (mid - end) * (1.0 - (2.0 * u - 1.0) * (2.0 * u - 1.0));
                let cls = std::mem::replace(&mut self.m.s.cls, METAL);
                self.rail(run(lo, lo + 0.04, 0.03, IRON));
                for i in 0..6 {
                    let (u0, u1) = (i as f64 / 6.0, (i + 1) as f64 / 6.0);
                    self.rail(Rail { a: at(u0), b: at(u1), ga: ga + (gb - ga) * u0, gb: ga + (gb - ga) * u1, h: [arch(u0) - 0.04, arch(u0), arch(u1) - 0.04, arch(u1)], t: 0.03, c: IRON });
                }
                let k = jround(span / R_EVERY).max(2.0) as usize;
                for i in 0..k {
                    let u = (i as f64 + 0.5) / k as f64;
                    let (p, g, tip) = (at(u), ga + (gb - ga) * u, arch(u) + 0.08);
                    self.m.cuboid(p, t, 0.022, 0.022, g, lo, tip, IRON);
                    self.pyramid(p, t, 0.05, g, tip, tip + 0.09, IRON);
                }
                self.m.s.cls = cls;
            }
            // the last pier: at the line's end (a corner's is the next segment's first)
            if s + 2 == n { self.pier(px[s + 1], t, bal, pw, h); }
        }
        self.lines += 1;
    }
    fn pier(&mut self, p: P2, t: P2, bal: bool, w: f64, h: f64) {
        if self.m.g.cut(p[0], p[1]) { return; }
        let (g, c) = (self.m.g.at(p[0], p[1]), self.m.s.c);
        if bal { self.m.cuboid(p, t, w, w, g, -0.2, h, c); return; }
        self.m.cuboid(p, t, w, w, g, -0.2, R_CAP * h, c);
        self.m.cuboid(p, t, w + 0.1, w + 0.1, g, R_CAP * h, R_CAP * h + 0.07, c);
        self.pyramid(p, t, w + 0.04, g, R_CAP * h + 0.07, h, c);
    }

    /// a metal barrier: posts at both ends and evenly between; between them a top rail, a second rail under it and a bottom
    /// rail, following the line's points and the ground; close upright bars from the bottom rail to the second. `low`: on a
    /// cream rendered wall this high (0: on the ground; the substation at Tabora No. 2), the height the whole's
    fn barrier_line(&mut self, px: &[P2], low: f64) {
        let (h, c, n) = (self.m.s.h.max(0.6 + low).min(2.0 + low), self.m.s.c, px.len());
        let (r1, r2, rb) = (h - B_RAIL, h - B_SECOND - B_RAIL / 2.0, low + B_BOTTOM - B_RAIL / 2.0);
        let mut at = vec![0.0];
        for s in 0..n - 1 { at.push(at[s] + hyp(px[s + 1][0] - px[s][0], px[s + 1][1] - px[s][1])); }
        let total = at[n - 1];
        if total < 0.1 { return; }
        let f0 = std::mem::replace(&mut self.m.fin, F_PAINT);
        let point = |d: f64| -> (P2, P2) {
            let mut s = 0;
            while s + 2 < n && at[s + 1] < d { s += 1; }
            let len = match at[s + 1] - at[s] { 0.0 => 1.0, l => l };
            let (f, e) = (((d - at[s]) / len).min(1.0).max(0.0), [px[s + 1][0] - px[s][0], px[s + 1][1] - px[s][1]]);
            ([px[s][0] + e[0] * f, px[s][1] + e[1] * f], [e[0] / len, e[1] / len])
        };
        // the rails, segment by segment (a gate or a forecourt that cuts the line leaves its segments out)
        for s in 0..n - 1 {
            let (a, b) = (px[s], px[s + 1]);
            if at[s + 1] - at[s] < 0.02 || self.m.g.cut((a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0) { continue; }
            let (ga, gb) = (self.m.g.at(a[0], a[1]), self.m.g.at(b[0], b[1]));
            for (h0, h1) in [(r1, h), (r2, r2 + B_RAIL), (rb, rb + B_RAIL)] { self.rail(Rail { a, b, ga, gb, h: [h0, h1, h0, h1], t: B_RAIL, c }); }
            if low > 0.0 { let f = std::mem::replace(&mut self.m.fin, 0); self.rail(Rail { a, b, ga, gb, h: [-0.25, low, -0.25, low], t: 0.2, c: LOW_WALL }); self.m.fin = f; }
        }
        // the posts, and the upright bars between them
        let np = jround(total / B_POST).max(1.0);
        let step = total / np;
        for i in 0..=np as usize {
            let (p, t) = point(i as f64 * step);
            if !self.m.g.cut(p[0], p[1]) { let g = self.m.g.at(p[0], p[1]); self.m.cuboid(p, t, B_POST_W, B_POST_W, g, low - 0.15, h + 0.01, c); }
        }
        let k = jround(total / B_EVERY).max(1.0);
        for i in 0..k as usize {
            let d = (i as f64 + 0.5) * (total / k);
            let off = d % step;
            // (a post stands there)
            if off < B_POST_W || step - off < B_POST_W { continue; }
            let (p, t) = point(d);
            if self.m.g.cut(p[0], p[1]) { continue; }
            // (an upright: its two broad faces only, 4 triangles; its 16 mm sides and top do not show, and a box of 10 a bar
            // made the barrier 77 triangles a metre: 118k over Alajo's, +0.4 ms from the air)
            let g = self.m.g.at(p[0], p[1]);
            let (n, x) = ([-t[1] * B_BAR / 2.0, t[0] * B_BAR / 2.0], [t[0] * B_BAR / 2.0, t[1] * B_BAR / 2.0]);
            for sd in [1.0, -1.0] {
                let o = [n[0] * sd, n[1] * sd];
                let q = [(-1.0, rb + B_RAIL), (1.0, rb + B_RAIL), (1.0, r2), (-1.0, r2)].map(|(e, v): (f64, f64)| self.m.vert(p[0] + x[0] * e + o[0], g + v, -(p[1] + x[1] * e + o[1]), 0.0, v, c));
                self.m.quad(q, [-t[1] * sd, 0.0, -t[0] * sd]);
            }
        }
        self.m.fin = f0;
        self.lines += 1;
    }

    /// a plain wall: panel, render, block, sheet, hoarding, the old one; with what crashes did to it
    fn plain_line(&mut self, px: &[P2], o: &Opts, dm: Vec<Dm>) {
        let (mat, hgt, c, n) = (self.m.s.mat, self.m.s.h, self.m.s.c, px.len());
        let old = mat == OLD;
        self.m.fin = if old { F_OLD } else { 0 };
        self.m.s.fin_h = if old { jround(hgt * 20.0).min(255.0) as u8 } else { 0 };
        let t = if mat == SHEET { 0.08 } else if mat == HOARDING { 0.06 } else { 0.2 };
        // (the blocks a crash took out, course by course, along this line: holes and breaches)
        let block = if mat == PANEL { [0.6, 1.2] } else { [0.225, 0.45] };
        // (each point's distance along the line, as damage_on measures it)
        let mut at = vec![0.0];
        for k in 0..n - 1 { let el = hyp(px[k + 1][0] - px[k][0], px[k + 1][1] - px[k][1]); at.push(at[k] + if el < 1e-3 { 0.0 } else { el }); }
        // the records drawn by their fracture (src/destruct), each over its span of the line; the rest the old way
        let (fx, rest) = self.spans_of(px, &at, dm, Crack::Wall { hgt, t, panel: mat == PANEL, mat }, None);
        let gone: Vec<Gone> = rest.iter().filter(|d| d.level >= 2.0).map(|d| Gone::of(d, hgt, block)).collect();
        // (where its piers are left out)
        let gaps: Vec<[f64; 3]> = rest.iter().filter(|d| d.level >= 3.0).map(|d| [d.p[0], d.p[1], crate::crash::breach_half(d.kj) + 0.6])
            .chain(fx.iter().filter(|f| f.rest).map(|f| [f.a[0] + f.t[0] * f.len / 2.0, f.a[1] + f.t[1] * f.len / 2.0, f.len / 2.0 + 0.3])).collect();
        for s in 0..n - 1 {
            let (a, d) = (px[s], [px[s + 1][0] - px[s][0], px[s + 1][1] - px[s][1]]);
            let (len, run) = (hyp(d[0], d[1]), at[s]);
            if len < 0.05 { continue; }
            let tt = [d[0] / len, d[1] / len];
            // a piece every 8 m, so the wall follows the ground; one piece where the ground under the segment is a straight
            // line (most of Accra), which draws the same wall with a fraction of the triangles
            let mut pieces = (len / 8.0).ceil().max(1.0) as usize;
            if pieces > 1 {
                let (g0, g1) = (self.m.g.at(a[0], a[1]), self.m.g.at(px[s + 1][0], px[s + 1][1]));
                if (1..pieces).all(|k| {
                    let f = k as f64 / pieces as f64;
                    (self.m.g.at(a[0] + d[0] * f, a[1] + d[1] * f) - (g0 + (g1 - g0) * f)).abs() < 0.05
                }) { pieces = 1; }
            }
            for k in 0..pieces {
                let (f0, f1) = (k as f64 / pieces as f64, (k + 1) as f64 / pieces as f64);
                let (mut p, mut q) = ([a[0] + d[0] * f0, a[1] + d[1] * f0], [a[0] + d[0] * f1, a[1] + d[1] * f1]);
                if k == 0 && s > 0 { p = [p[0] - tt[0] * t / 2.0, p[1] - tt[1] * t / 2.0]; }
                if k == pieces - 1 && s + 2 < n { q = [q[0] + tt[0] * t / 2.0, q[1] + tt[1] * t / 2.0]; }
                if self.m.g.cut((p[0] + q[0]) / 2.0, (p[1] + q[1]) / 2.0) { continue; }
                let (ga, gb) = (self.m.g.at(p[0], p[1]), self.m.g.at(q[0], q[1]));
                let (u0, u1) = (run + len * f0, run + len * f1);
                // (a piece a crash took blocks out of: drawn course by course round them)
                if gone.iter().any(|g| g.cs.iter().any(|k| g.s + k.b > u0 && g.s + k.a < u1)) {
                    self.damaged_piece(p, q, [ga, gb], [u0, u1], tt, t, &gone, o.spikes);
                    continue;
                }
                // (a piece a fractured span runs into: the plain wall either side of it; the span is drawn below)
                let mut spans: Vec<[f64; 2]> = fx.iter().filter(|f| f.rest && f.seg == s && f.s0 < u1 && f.s1 > u0).map(|f| [f.s0, f.s1]).collect();
                if spans.is_empty() { self.plain_piece(p, q, [ga, gb], [u0, u1], tt, t, o.spikes); continue; }
                accra_ground::small::sort(&mut spans, |p, q| p[0].total_cmp(&q[0]).is_lt());
                let on = |u: f64| [a[0] + tt[0] * (u - run), a[1] + tt[1] * (u - run)];
                let mut from = u0;
                for f in spans.iter().map(Some).chain([None]) {
                    let to = f.map_or(u1, |f| f[0]);
                    if to > from + 0.005 {
                        let (x, y) = (if from == u0 { p } else { on(from) }, if to == u1 { q } else { on(to) });
                        let g = [self.m.g.at(x[0], x[1]), self.m.g.at(y[0], y[1])];
                        self.plain_piece(x, y, g, [from, to], tt, t, o.spikes);
                    }
                    if let Some(f) = f { from = from.max(f[1]); }
                }
            }
        }
        if o.piers && [PANEL, RENDER, BLOCK, OLD].contains(&mat) {
            let panel = mat == PANEL;
            self.piers_along(px, at[n - 1], t, if panel { 0.18 } else { 0.08 }, o, lighten(c, if panel { 0.08 } else { 0.03 }), &gaps);
        }
        // the fractured spans: what stays, the cracks on both faces, the pieces (once)
        for f in &fx { self.span_mesh(f, Some(t), if mat == PANEL { 2.0 } else { 1.0 }); }
        // the rest's cracks, on both faces, and the rubble of a breach
        if mat != SHEET && mat != HOARDING {
            for d in &rest {
                self.crack_on(px, d, t / 2.0 + 0.004, 1.0, &gone);
                self.crack_on(px, d, t / 2.0 + 0.004, -1.0, &gone);
                if d.level >= 3.0 { self.rubble_at(d, block); }
            }
        }
        (self.m.fin, self.m.s.fin_h) = (0, 0);
        self.lines += 1;
    }
    /// a piece of the plain wall: its two faces and its top (and its spikes)
    #[allow(clippy::too_many_arguments)]
    fn plain_piece(&mut self, a: P2, b: P2, g: [f64; 2], u: [f64; 2], d: P2, t: f64, spikes: bool) {
        let (h, c, n) = (self.m.s.h, self.m.s.c, [-d[1], d[0]]);
        let off = |p: P2, s: f64| [p[0] + n[0] * t / 2.0 * s, p[1] + n[1] * t / 2.0 * s];
        let (al, bl, ar, br) = (off(a, 1.0), off(b, 1.0), off(a, -1.0), off(b, -1.0));
        let ([ga, gb], [u0, u1]) = (g, u);
        let mut q = |v: [(P2, f64, f64, f64); 4], o: P3| {
            let k = v.map(|(p, g, u, h)| self.m.vert(p[0], g + h, -p[1], u, h, c));
            self.m.quad(k, o);
        };
        q([(al, ga, u0, -0.2), (bl, gb, u1, -0.2), (bl, gb, u1, h), (al, ga, u0, h)], [n[0], 0.0, -n[1]]);
        q([(br, gb, u1, -0.2), (ar, ga, u0, -0.2), (ar, ga, u0, h), (br, gb, u1, h)], [-n[0], 0.0, n[1]]);
        q([(al, ga, u0, h), (bl, gb, u1, h), (br, gb, u1, h), (ar, ga, u0, h)], [0.0, 1.0, 0.0]);
        // spikes set along its top (picture 8)
        if spikes { self.spikes(a, ga + h, b, gb + h); }
    }
    pub(crate) fn spikes(&mut self, a: P2, za: f64, b: P2, zb: f64) {
        self.spk.extend([a[0], a[1], za, b[0], b[1], zb, self.m.s.seed as f64].map(|x| x as f32));
    }

    /// a wall's piers: `o.pier_w` along it, `o.pier_d` proud of each face of a wall `t` thick, `over` above its top, centred
    /// on its ends, its corners sharper than 35 degrees and evenly between them about `o.pier_every` apart (`total`: its
    /// length), but none in a breach. A pier where a gate cut the wall stands inside the gate's own pier
    #[allow(clippy::too_many_arguments)]
    fn piers_along(&mut self, px: &[P2], total: f64, t: f64, over: f64, o: &Opts, c: Rgb, gaps: &[[f64; 3]]) {
        let n = px.len();
        if total < 0.3 { return; }
        let seg = |s: usize| [px[s + 1][0] - px[s][0], px[s + 1][1] - px[s][1]];
        let leg = |s: usize| { let e = seg(s); hyp(e[0], e[1]) };
        // (the line's anchors: its ends and sharp corners, as distances along it)
        let (mut at, mut d) = (vec![0.0], 0.0);
        for s in 0..n - 1 {
            d += leg(s);
            if s + 2 < n {
                let (e0, e1) = (seg(s), seg(s + 1));
                let turn = e1[1].atan2(e1[0]) - e0[1].atan2(e0[0]);
                if turn.sin().atan2(turn.cos()).abs() > 0.61 && d - at[at.len() - 1] > 0.5 { at.push(d); }
            }
        }
        let z = at.len() - 1;
        if total - at[z] < 0.5 { at[z] = total; } else { at.push(total); }
        let (fin0, hgt) = (std::mem::replace(&mut self.m.s.fin_h, 0), self.m.s.h);
        let mut places = vec![];
        for w in at.windows(2) {
            let k = jround((w[1] - w[0]) / o.pier_every.max(0.5)).max(1.0);
            for j in 0..k as usize { places.push(w[0] + ((w[1] - w[0]) * j as f64) / k); }
        }
        places.push(total);
        let (mut s, mut s0) = (0, 0.0);
        for pos in places {
            // (the segment it falls in, walking on: positions come in order)
            while s + 2 < n && s0 + leg(s) < pos - 1e-6 { s0 += leg(s); s += 1; }
            let e = seg(s);
            let len = match leg(s) { 0.0 => 1.0, l => l };
            let f = ((pos - s0) / len).max(0.0).min(1.0);
            let p = [px[s][0] + e[0] * f, px[s][1] + e[1] * f];
            if self.m.g.cut(p[0], p[1]) || gaps.iter().any(|q| hyp(q[0] - p[0], q[1] - p[1]) < q[2]) { continue; }
            let g = self.m.g.at(p[0], p[1]);
            let top = g + hgt + over;
            self.prism(Prism { p, t: [e[0] / len, e[1] / len], la: o.pier_w, wa: t + 2.0 * o.pier_d, g, yb: g - 0.2, yt: top, yt1: top, u0: pos - o.pier_w / 2.0, c });
        }
        self.m.s.fin_h = fin0;
    }

    /// picture 7's wall: panels of about 1.9 m along the line, each stood `o.stagger` out of it or back from it in turn and
    /// level on top (stepping down a slope), in a rough sprayed render. Their ends show where one stands out of the next.
    /// With spikes, a run along each panel's top
    fn staggered(&mut self, px: &[P2], o: &Opts) {
        self.m.fin = F_ROUGH;
        let (t, hgt, c) = (0.2, self.m.s.h, self.m.s.c);
        let (mut run, mut k) = (0.0, (self.m.s.seed & 1) as usize);
        for w in px.windows(2) {
            let (a, d) = (w[0], [w[1][0] - w[0][0], w[1][1] - w[0][1]]);
            let len = hyp(d[0], d[1]);
            if len < 0.05 { continue; }
            let (d1, np) = ([d[0] / len, d[1] / len], jround(len / STAGGER).max(1.0));
            let (n, pl) = ([-d1[1], d1[0]], len / np);
            for p in 0..np as usize {
                k += 1;
                let f = (p as f64 + 0.5) / np;
                let m = [a[0] + d[0] * f, a[1] + d[1] * f];
                if self.m.g.cut(m[0], m[1]) { continue; }
                let off = if (k - 1) & 1 == 1 { 1.0 } else { -1.0 } * o.stagger;
                let q = [m[0] + n[0] * off, m[1] + n[1] * off];
                let ga = self.m.g.at(m[0] - d1[0] * pl / 2.0, m[1] - d1[1] * pl / 2.0);
                let gb = self.m.g.at(m[0] + d1[0] * pl / 2.0, m[1] + d1[1] * pl / 2.0);
                let gm = self.m.g.at(q[0], q[1]);
                // (each panel a little longer than its share, so the steps close up: the ends show only where it stands out)
                let (top, hl) = (ga.max(gb).max(gm) + hgt - 0.5 * (ga - gb).abs(), (pl + t * 0.5) / 2.0);
                self.prism(Prism { p: q, t: d1, la: pl + t * 0.5, wa: t, g: gm, yb: ga.min(gb) - 0.2, yt: top, yt1: top, u0: run + len * f - pl / 2.0, c });
                if o.spikes { self.spikes([q[0] - d1[0] * hl, q[1] - d1[1] * hl], top, [q[0] + d1[0] * hl, q[1] + d1[1] * hl], top); }
            }
            run += len;
        }
        self.m.fin = 0;
        self.lines += 1;
    }

    /// the median barrier: the New Jersey section swept along the line in its precast units end to end, closed where the
    /// barrier stops (its ends, a gate's or a forecourt's cut), mitred round the line's corners, on the ground; its ends
    /// tapered where the options say (the top sloping down over that many metres to where the section's lower slope begins,
    /// Kobina's picture of 15 Nov 2026); where the wall stands higher than the barrier, a square wire mesh up to its height
    /// over the barrier's full-height length (a wire panel a unit: src/render/wireMesh.ts) on rusted posts
    fn median_line(&mut self, px0: &[P2], o: &Opts) {
        // the line without its doubled points, and each point's distance along it
        let (mut px, mut at): (Vec<P2>, Vec<f64>) = (vec![], vec![]);
        for p in px0 {
            let Some(q) = px.last() else { px.push(*p); at.push(0.0); continue };
            let d = hyp(p[0] - q[0], p[1] - q[1]);
            if d < 0.05 { continue; }
            at.push(at[at.len() - 1] + d);
            px.push(*p);
        }
        let n = px.len();
        let total = at.last().copied().unwrap_or(0.0);
        if n < 2 || total < 0.05 { return; }
        let (i0, hgt) = (self.m.idx.len() as u32, self.m.s.h);
        let (mut ta, mut tb) = (o.taper_a.max(0.0), o.taper_b.max(0.0));
        if ta + tb > total { let f = total / (ta + tb); ta *= f; tb *= f; }
        // the barrier's top at a distance along the line
        let top = |u: f64| {
            let mut h = M_H;
            if ta > 0.0 && u < ta { h = M_TIP + (M_H - M_TIP) * (u / ta); }
            if tb > 0.0 && u > total - tb { h = h.min(M_TIP + (M_H - M_TIP) * ((total - u) / tb)); }
            h
        };
        // pieces broken off by crashes: those drawn by their fracture, each over its span, clear of the tapers; the rest the
        // old way, and where along the line a station is in one
        let dm = if self.damage.is_empty() { vec![] } else { self.damage_on(&px, 1.0) };
        let (fx, rest) = self.spans_of(&px, &at, dm, Crack::Jersey, Some([ta - 1e-3, total - tb + 1e-3]));
        let chips: Vec<Chip> = rest.iter().filter(|d| d.level >= 2.0).map(Chip::of).collect();
        // each point's offset direction: the segment's normal at the ends, the mitre (bisector, lengthened) at a corner
        let mitre: Vec<P2> = (0..n).map(|i| {
            let (s0, s1) = (i.saturating_sub(1), if i < n - 1 { i } else { n - 2 });
            let nrm = |s: usize| { let l = at[s + 1] - at[s]; [-(px[s + 1][1] - px[s][1]) / l, (px[s + 1][0] - px[s][0]) / l] };
            let (a, b) = (nrm(s0), nrm(s1));
            let m = [a[0] + b[0], a[1] + b[1]];
            let l = hyp(m[0], m[1]);
            if l < 1e-6 { return b; }
            let m = [m[0] / l, m[1] / l];
            let k = 1.0 / (m[0] * b[0] + m[1] * b[1]).max(0.5);
            [m[0] * k, m[1] * k]
        }).collect();
        let units_of = |s: usize| jround((at[s + 1] - at[s]) / M_UNIT).max(1.0) as usize;
        let meshed = hgt > M_H + 0.2;
        for s in 0..n - 1 {
            let (a, len, d) = (px[s], at[s + 1] - at[s], [px[s + 1][0] - px[s][0], px[s + 1][1] - px[s][1]]);
            let t = [d[0] / len, d[1] / len];
            let nn = [-t[1], t[0]];
            let units = units_of(s);
            // (a unit is left out where a gate or a forecourt cuts the line)
            let cut_at = |w: &Walls, s: usize, k: usize, ks: usize| {
                let f = (k as f64 + 0.5) / ks as f64;
                w.m.g.cut(px[s][0] + (px[s + 1][0] - px[s][0]) * f, px[s][1] + (px[s + 1][1] - px[s][1]) * f)
            };
            let st = |w: &Walls, u: f64| {
                let f = (u - at[s]) / len;
                let p = [a[0] + d[0] * f, a[1] + d[1] * f];
                // (the mitre at the segment's own points, the segment's normal between)
                let o = if f < 1e-6 { mitre[s] } else if f > 1.0 - 1e-6 { mitre[s + 1] } else { nn };
                Cross { p, n: o, g: w.m.g.at(p[0], p[1]), h: top(u), u }
            };
            for k in 0..units {
                if cut_at(self, s, k, units) { continue; }
                let (ua, ub) = (at[s] + len * (k as f64 / units as f64), at[s] + len * ((k + 1) as f64 / units as f64));
                // the stations: the unit's ends and where a taper begins inside it
                let mut us = vec![ua];
                for u in [ta, total - tb] { if u > ua + 0.02 && u < ub - 0.02 { us.push(u); } }
                // (and where a broken-off piece begins and ends: its broken faces over the few centimetres either side; and where
                // a fractured span begins and ends: its own mesh between)
                for u in chips.iter().flat_map(|k| [k.s0, k.s0 + k.ea, k.s1 - k.eb, k.s1]).chain(fx.iter().filter(|f| f.rest).flat_map(|f| [f.s0, f.s1])) {
                    if u > ua + 0.005 && u < ub - 0.005 { us.push(u); }
                }
                us.push(ub);
                accra_ground::small::sort_total(&mut us);
                // (the unit as the game's collision: its middle, the ground there, its top as the mean of its ends')
                let f = ((ua + ub) / 2.0 - at[s]) / len;
                let p = [a[0] + d[0] * f, a[1] + d[1] * f];
                let g = self.m.g.at(p[0], p[1]);
                self.brec.extend([0.0, p[0], p[1], g, (ub - ua) / 2.0, t[1].atan2(t[0]), (top(ua) + top(ub)) / 2.0, if meshed { hgt } else { 0.0 }].map(|x| x as f32));
                let mut from = st(self, us[0]);
                for i in 1..us.len() {
                    let to = st(self, us[i]);
                    let mid = (us[i - 1] + us[i]) / 2.0;
                    if !fx.iter().any(|f| f.rest && mid > f.s0 && mid < f.s1) { self.unit(&from, &to, nn, &chips); }
                    from = to;
                }
                // its ends closed where the barrier stops: the line's ends, and beside a unit cut away or knocked out (the units
                // meet end to end, so a joint needs no faces: 14 triangles a unit, not 26)
                let prev = if k > 0 { cut_at(self, s, k - 1, units) } else { s == 0 || cut_at(self, s - 1, units_of(s - 1) - 1, units_of(s - 1)) };
                let next = if k + 1 < units { cut_at(self, s, k + 1, units) } else { s + 2 >= n || cut_at(self, s + 1, 0, units_of(s + 1)) };
                if prev { let q = st(self, ua); self.unit_end(&q, t, -1.0); }
                if next { let q = st(self, ub); self.unit_end(&q, t, 1.0); }
                // the mesh over the barrier's full height: one wire panel a unit, on the line (src/render/wireMesh.ts: drawn
                // from both sides, as thick as its wires cover it from where it is seen)
                if meshed {
                    let (m0, m1) = (ua.max(ta), ub.min(total - tb));
                    if m1 - m0 > 0.05 {
                        let (p, q) = (st(self, m0), st(self, m1));
                        self.wire_panel([p.p[0], p.p[1], p.g + M_H], [q.p[0], q.p[1], q.g + M_H], hgt - M_H, m0, m1);
                    }
                }
            }
            // the mesh's posts along it (and at its ends)
            if !meshed { continue; }
            let (posts, m0, m1) = (jround(len / M_POST).max(1.0) as usize, ta, total - tb);
            for k in 0..=posts {
                if k == posts && s + 2 < n { continue; }
                let on = |k: f64| at[s] + len * (k / posts as f64);
                let k = k as f64;
                let mut u = on(k);
                if u < m0 - 0.01 || u > m1 + 0.01 {
                    // (the post where the mesh begins or ends over a taper)
                    if m0 > at[s] && m0 < at[s + 1] && u < m0 && on(k + 1.0) > m0 { u = m0; }
                    else if m1 > at[s] && m1 < at[s + 1] && u > m1 && on(k - 1.0) < m1 { u = m1; }
                    else { continue; }
                }
                let p = [a[0] + d[0] * ((u - at[s]) / len), a[1] + d[1] * ((u - at[s]) / len)];
                if self.m.g.cut(p[0], p[1]) { continue; }
                // (rusted as the wires are: the walls' program takes a vertex colour as linear, the wires' as sRGB; the
                // painted-steel finish, its rust in patches, and no dado or dust)
                self.m.fin = F_PAINT;
                let g = self.m.g.at(p[0], p[1]);
                self.m.cuboid(p, t, 0.05, 0.05, g, M_H, hgt + 0.03, RUST_LIN);
                self.m.fin = 0;
            }
        }
        // the fractured spans: what stays of each, the cracks on its struck face, its pieces (once)
        for f in &fx { self.span_mesh(f, None, 0.0); }
        // the old way's cracks: on the struck side's upper face (from its slope break to its top), from where it was struck
        for d in &rest { self.jersey_cracks(&px, d, top(d.s)); }
        self.bar_tri.extend([i0, self.m.idx.len() as u32]);
        self.lines += 1;
    }
    /// one piece of the sweep between two stations
    fn unit(&mut self, a: &Cross, b: &Cross, n: P2, chips: &[Chip]) {
        let at = |u: f64| chips.iter().find(|k| u >= k.s0 + k.ea - 1e-4 && u <= k.s1 - k.eb + 1e-4);
        let (ca, cb, c) = (at(a.u), at(b.u), self.m.s.c);
        let ck = ca.or(cb);
        for q in 0..7 {
            let ([o0, h0], [o1, h1]) = (section(a.h, q, ca), section(a.h, q + 1, ca));
            let ([p0, k0], [p1, k1]) = (section(b.h, q, cb), section(b.h, q + 1, cb));
            // (the faces a break went through: rough, the concrete's inside)
            let broke = ck.is_some_and(|k| q == 3 || if k.side > 0.0 { q == 4 || (k.inset < 0.3 && q == 5) } else { q == 2 || (k.inset < 0.3 && q == 1) });
            self.m.fin = if broke { F_ROUGH } else { 0 };
            let (om, hm) = ((o0 + o1) / 2.0, (h0 + h1) / 2.0);
            // (the face's outward normal: out from the section's middle, three.js axes)
            let (sx, sy) = (o1 - o0, h1 - h0);
            let sl = match hyp(sx, sy) { 0.0 => 1.0, l => l };
            let (on, ou) = (sy / sl, -sx / sl);
            let sgn = if on * om + ou * (hm - 0.4) > 0.0 { 1.0 } else { -1.0 };
            let out = [n[0] * on * sgn, ou * sgn, -n[1] * on * sgn];
            let four = [(a, o0, h0), (b, p0, k0), (b, p1, k1), (a, o1, h1)];
            if let Some(look) = self.look {
                // (an upright face's metres run the way the shader's do, (n.z, -n.x) of its normal: back along the line on
                // its left. Its top: along it, and across)
                let l = if broke { self.fresh } else { look };
                let (up, sd, kc) = (out[1] > 0.7, if n[0] * out[0] - n[1] * out[2] > 0.0 { -1.0 } else { 1.0 }, if broke { KTINT } else { self.tint });
                let seed = self.m.s.seed as f64 * 4.0;
                let k = four.map(|(s, o, h)| self.kvert(s.p[0] + s.n[0] * o, s.g + h, -(s.p[1] + s.n[1] * o), seed + if up { s.u } else { s.u * sd }, if up { o } else { 0.0 }, h, s.h, kc, &l));
                self.kquad(k, out);
                continue;
            }
            let k = four.map(|(s, o, h)| self.m.vert(s.p[0] + s.n[0] * o, s.g + h, -(s.p[1] + s.n[1] * o), s.u, h, if broke { BROKEN } else { c }));
            self.m.quad(k, out);
        }
        self.m.fin = 0;
    }
    /// a unit's end closed: the section in three bands, facing along the line (sgn -1 at its start, 1 at its end)
    fn unit_end(&mut self, s: &Cross, t: P2, sgn: f64) {
        let (out, c) = ([t[0] * sgn, 0.0, -t[1] * sgn], self.m.s.c);
        for four in [[0, 1, 6, 7], [1, 2, 5, 6], [2, 3, 4, 5]] {
            let q = four.map(|q| section(s.h, q, None));
            if let Some(look) = self.look {
                let tint = self.tint;
                let k = q.map(|[o, h]| self.kvert(s.p[0] + s.n[0] * o, s.g + h, -(s.p[1] + s.n[1] * o), o * sgn, 0.0, h, s.h, tint, &look));
                self.kquad(k, out);
            } else {
                let k = q.map(|[o, h]| self.m.vert(s.p[0] + s.n[0] * o, s.g + h, -(s.p[1] + s.n[1] * o), s.u + o, h, c));
                self.m.quad(k, out);
            }
        }
    }
    /// the welded square mesh over a jersey barrier from a to b (x, y, foot), `h` high, its height in its uv rounded to its
    /// rows (a wire along its top)
    fn wire_panel(&mut self, a: P3, b: P3, h: f64, u0: f64, u1: f64) {
        if !self.m.s.wires { return; }
        let (top, c) = (jround(h / M_MESH).max(1.0) * M_MESH, RUST[0] as f64 * 65536.0 + RUST[1] as f64 * 256.0 + RUST[2] as f64);
        for (p, dh, u, v) in [(a, 0.0, u0, 0.0), (b, 0.0, u1, 0.0), (b, h, u1, top), (a, h, u0, top)] {
            self.m.wv.extend([p[0], p[2] + dh, -p[1], u, v, K_SQUARE, c].map(|x| x as f32));
        }
        self.m.wire_quad();
    }

    /// the steel guard rail: galvanised W-beams, their top at the wall's height, on both faces of the posts (a median's) or
    /// on one (`faces`), bolted through spacer blocks to posts about 2 m apart; the beams in panels of about 4 m that follow
    /// the ground, mitred at the line's corners, each run's ends turned back past its last post towards the line (on a
    /// median the two beams' ends close up). Every part takes the galvanised finish (the facade shader's zinc)
    fn guard_line(&mut self, px: &[P2], faces: f64) {
        let (top, back, c) = (self.m.s.h.max(0.45).min(1.5), G_POST_W / 2.0 + G_BLOCK, self.m.s.c);
        let (bot, i0) = (top - G_DEPTH, self.m.idx.len() as u32);
        let sides: &[f64] = if faces == 1.0 { &[1.0] } else if faces == 2.0 { &[-1.0] } else { &[1.0, -1.0] };
        let blk = c.map(|v| jround(v as f64 * 0.82) as u8);
        self.m.fin = F_GALV;
        // the stations along it: every corner and a panel's end about every G_UNIT between; a stretch a gate or a landmark's
        // forecourt takes out parts it into runs
        let (mut runs, mut cur, mut dist): (Vec<Vec<Station>>, Vec<Station>, f64) = (vec![], vec![], 0.0);
        for w in px.windows(2) {
            let (a, d) = (w[0], [w[1][0] - w[0][0], w[1][1] - w[0][1]]);
            let len = hyp(d[0], d[1]);
            if len < 0.05 { continue; }
            let (tx, ty) = (d[0] / len, d[1] / len);
            let k = jround(len / G_UNIT).max(1.0);
            for i in 0..=k as usize {
                // (a corner's station is the segment before's last)
                if i == 0 && !cur.is_empty() { continue; }
                let f = i as f64 / k;
                let (x, y) = (a[0] + d[0] * f, a[1] + d[1] * f);
                if i > 0 && self.m.g.cut(x - d[0] / k / 2.0, y - d[1] / k / 2.0) {
                    if cur.len() > 1 { runs.push(std::mem::take(&mut cur)); }
                    cur.clear();
                    continue;
                }
                let st = Station { x, y, nx: -ty, ny: tx, tx, ty, m: 1.0, d: dist + len * f };
                if cur.is_empty() && i > 0 { cur.push(Station { x: x - d[0] / k, y: y - d[1] / k, d: dist + len * (f - 1.0 / k), ..st }); }
                cur.push(st);
            }
            dist += len;
        }
        if cur.len() > 1 { runs.push(cur); }
        for mut r in runs {
            // (at a corner the beams meet on the bisector: the normal there the two segments' between, lengthened)
            for i in 1..r.len() - 1 {
                let (a, b, q) = (r[i - 1], r[i + 1], r[i]);
                let (u, v) = ([q.x - a.x, q.y - a.y], [b.x - q.x, b.y - q.y]);
                let one = |l: f64| if l == 0.0 { 1.0 } else { l };
                let (la, lb) = (one(hyp(u[0], u[1])), one(hyp(v[0], v[1])));
                let t = [u[0] / la + v[0] / lb, u[1] / la + v[1] / lb];
                let tl = hyp(t[0], t[1]);
                if tl < 1e-3 { continue; }
                let n = [-t[1] / tl, t[0] / tl];
                (r[i].nx, r[i].ny) = (n[0], n[1]);
                r[i].m = 1.0 / (n[0] * -(u[1] / la) + n[1] * (u[0] / la)).max(0.5);
            }
            // bent by a crash this session: stations every half metre along the bend, each pushed the way the car went by the
            // bend's depth, eased to nothing at its reach (src/game/barriers.ts); the posts and beams follow them
            if !self.bends.is_empty() { self.bend(&mut r); }
            let l = r[r.len() - 1].d - r[0].d;
            // the posts: one inside each end, evenly between about G_POST apart
            let np = jround((l - 0.5).max(0.0) / G_POST).max(1.0);
            let (mut post, mut j): (Vec<P2>, usize) = (vec![], 0);
            for i in 0..=np as usize {
                let d = r[0].d + 0.25 + ((l - 0.5).max(0.0) * i as f64) / np;
                while j + 2 < r.len() && r[j + 1].d < d { j += 1; }
                let (a, b) = (r[j], r[j + 1]);
                let f = ((d - a.d) / (b.d - a.d).max(1e-6)).max(0.0).min(1.0);
                let (p, t) = ([a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f], [b.x - a.x, b.y - a.y]);
                let tl = match hyp(t[0], t[1]) { 0.0 => 1.0, l => l };
                let (g, t1) = (self.m.g.at(p[0], p[1]), [t[0] / tl, t[1] / tl]);
                post.push(p);
                self.m.cuboid(p, t1, G_POST_T, G_POST_W, g, -0.25, top - 0.03, c);
                for sd in sides {
                    let o = sd * (G_POST_W / 2.0 + G_BLOCK / 2.0);
                    self.m.cuboid([p[0] + (-t[1] / tl) * o, p[1] + (t[0] / tl) * o], t1, G_POST_T, G_BLOCK, g, bot + 0.03, top - 0.05, blk);
                }
            }
            // the spans between the posts (the end ones out to the beams' turned-back ends) as the game's collision: a span from
            // post to post, its middle across the line where the beams are (both faces: on the line; one: towards it)
            let across = if faces == 1.0 { 1.0 } else if faces == 2.0 { -1.0 } else { 0.0 };
            let deep = if across != 0.0 { (back + G_RIDGE - G_POST_W / 2.0) / 2.0 } else { 0.0 };
            for k in 0..post.len() - 1 {
                let (a, b) = (post[k], post[k + 1]);
                let u = [b[0] - a[0], b[1] - a[1]];
                let ul = hyp(u[0], u[1]);
                if ul < 0.05 { continue; }
                let u = [u[0] / ul, u[1] / ul];
                // (the end spans run on past their outer post to where the beam turns back)
                let (ea, eb) = (if k == 0 { 0.25 + G_FLARE } else { 0.0 }, if k + 2 == post.len() { 0.25 + G_FLARE } else { 0.0 });
                let (p, q) = ([a[0] - u[0] * ea, a[1] - u[1] * ea], [b[0] + u[0] * eb, b[1] + u[1] * eb]);
                let m = [(p[0] + q[0]) / 2.0 - u[1] * deep * across, (p[1] + q[1]) / 2.0 + u[0] * deep * across];
                let g = self.m.g.at(m[0], m[1]);
                self.brec.extend([1.0, m[0], m[1], g, hyp(q[0] - p[0], q[1] - p[1]) / 2.0, u[1].atan2(u[0]), top, faces].map(|x| x as f32));
            }
            // the beams: each face's section swept from station to station, and the turned-back ends
            let ends = |s: &Station, way: f64| Station { x: s.x + s.tx * way * G_FLARE, y: s.y + s.ty * way * G_FLARE, m: 1.0, d: s.d + way * G_FLARE, ..*s };
            for &sd in sides {
                let mut prev: Option<([u32; 10], [u32; 10])> = None;
                let line = std::iter::once((ends(&r[0], -1.0), back * 0.35)).chain(r.iter().map(|s| (*s, back))).chain(std::iter::once((ends(&r[r.len() - 1], 1.0), back * 0.35)));
                for (s, bk) in line {
                    let g = self.m.g.at(s.x, s.y);
                    let (mut front, mut rear) = ([0u32; 10], [0u32; 10]);
                    for (q, [o, z]) in G_W.into_iter().enumerate() {
                        let (off, offb) = (sd * (bk + o) * s.m, sd * (bk + o - 0.004) * s.m);
                        front[q] = self.m.vert(s.x + s.nx * off, g + bot + z, -(s.y + s.ny * off), s.d, bot + z, c);
                        rear[q] = self.m.vert(s.x + s.nx * offb, g + bot + z, -(s.y + s.ny * offb), s.d, bot + z, c);
                    }
                    if let Some((pf, pb)) = prev {
                        for q in 0..G_W.len() - 1 {
                            // (the face's outward normal in the section, out from the posts on this side: three.js axes)
                            let (so, sz) = (G_W[q + 1][0] - G_W[q][0], G_W[q + 1][1] - G_W[q][1]);
                            let sl = match hyp(so, sz) { 0.0 => 1.0, l => l };
                            let (on, oz) = (sz / sl, -so / sl);
                            let out = [s.nx * on * sd, oz, -s.ny * on * sd];
                            self.m.quad([pf[q], front[q], front[q + 1], pf[q + 1]], out);
                            self.m.quad([pb[q], rear[q], rear[q + 1], pb[q + 1]], out.map(|v| -v));
                        }
                    }
                    prev = Some((front, rear));
                }
            }
        }
        self.m.fin = 0;
        self.bar_tri.extend([i0, self.m.idx.len() as u32]);
        self.lines += 1;
    }
    /// a run of a guard rail's stations bent where a crash bent it (BEND_REC: x, y, push, depth, reach): stations added every
    /// half metre over each bend's reach, each moved the way the car pushed by the depth eased to its reach
    fn bend(&self, r: &mut Vec<Station>) {
        for b in self.bends.chunks_exact(6) {
            let [bx, by, px, py, depth, reach]: [f64; 6] = std::array::from_fn(|k| b[k] as f64);
            // the nearest point of the run to the bend, as a distance along it
            let (mut best, mut bd) = (f64::INFINITY, 0.0);
            for w in r.windows(2) {
                let (a, b) = (w[0], w[1]);
                let (ex, ey) = (b.x - a.x, b.y - a.y);
                let el = match ex * ex + ey * ey { 0.0 => 1.0, l => l };
                let f = (((bx - a.x) * ex + (by - a.y) * ey) / el).max(0.0).min(1.0);
                let (qx, qy) = (a.x + ex * f - bx, a.y + ey * f - by);
                let q = qx * qx + qy * qy;
                if q < best { best = q; bd = a.d + (b.d - a.d) * f; }
            }
            if best > 2.5 * 2.5 { continue; }
            // (the stations over its reach, half a metre apart, each where the run is)
            let mut d = bd - reach + 0.25;
            while d < bd + reach {
                let at = d;
                d += 0.5;
                if at <= r[0].d + 0.05 || at >= r[r.len() - 1].d - 0.05 { continue; }
                let mut i = 0;
                while i + 2 < r.len() && r[i + 1].d < at { i += 1; }
                let (a, b) = (r[i], r[i + 1]);
                if (a.d - at).abs() < 0.1 || (b.d - at).abs() < 0.1 { continue; }
                let (f, same) = ((at - a.d) / (b.d - a.d), a.tx == b.tx && a.ty == b.ty);
                r.insert(i + 1, Station { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, nx: if same { a.nx } else { -b.ty }, ny: if same { a.ny } else { b.tx }, tx: b.tx, ty: b.ty, m: 1.0, d: at });
            }
            for s in r.iter_mut() {
                let u = (s.d - bd).abs() / reach;
                if u >= 1.0 { continue; }
                let w = depth * (0.5 + 0.5 * (std::f64::consts::PI * u).cos());
                s.x += px * w;
                s.y += py * w;
            }
        }
    }

    pub(crate) fn centre(&self) -> (P2, f64) { (self.centre, self.size) }
    pub(crate) fn next_span(&mut self) -> u32 { self.spans_made += 1; self.spans_made - 1 }
}

/// a station of a jersey barrier's sweep: where, its offset direction, the ground, its top, how far along
struct Cross { p: P2, n: P2, g: f64, h: f64, u: f64 }

/// the jersey section's corner q, its top at h: out from the line, over the ground. With a piece broken off its top on one
/// side, `ch`: that side's top corner knocked down and in; a large piece takes that side's upper face down past its slope
/// break, and the other corner a little
fn section(h: f64, q: usize, ch: Option<&Chip>) -> [f64; 2] {
    const F: f64 = M_FOOT / 2.0;
    let xt = 0.125 - 0.05 * (h - M_TIP) / (M_H - M_TIP);
    if let Some(ch) = ch {
        let (sd, big) = (ch.side, ch.inset < 0.3);
        if (q == 4 && sd > 0.0) || (q == 3 && sd < 0.0) { return [sd * (xt * ch.inset).max(0.02), (h - ch.drop).max(M_TIP - 0.06)]; }
        if big && ((q == 5 && sd > 0.0) || (q == 2 && sd < 0.0)) { return [sd * 0.105, M_TIP - 0.05]; }
        if big && ((q == 3 && sd > 0.0) || (q == 4 && sd < 0.0)) { return [-sd * xt, h - ch.drop * 0.3]; }
    }
    [[-F, -0.15], [-F, 0.075], [-0.125, M_TIP], [-xt, h], [xt, h], [0.125, M_TIP], [F, 0.075], [F, -0.15]][q]
}
