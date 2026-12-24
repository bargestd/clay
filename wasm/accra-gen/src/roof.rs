//! Building shells for M5: walls, straight-skeleton roofs (hip, gable, capped hip), flat roofs with parapets and
//! mono-pitch roofs, with a fallback chain (skeleton -> hip without eaves -> flat with parapet).
//!
//! Output buffers use three.js axes (x east, y up, z = -north) and absolute local metres, like the M0 extruder.
//! Per-vertex attributes: position, uv, colour (rgb) and a 4-byte style [surface class, type, floors, seed] the facade
//! and roof shaders read. Surface classes are shared with `src/gen/buildings.ts` (CLS_*).

use crate::skeleton::{signed_area, Skeleton};
use earcut::Earcut;

#[path = "roofparts.rs"]
mod parts;
#[path = "thatch.rs"]
pub mod thatch;
pub use parts::{CLS_TRIM, PF_BOX, PF_COPING, PF_FASCIA, PF_GUTTER, PART_CAP, PART_COPING, PART_FASCIA, PART_FLASHING as PART_FLASHING_PUB, PART_GUTTER, PART_PIPE, PART_RIDGE_TILE};

pub const CLS_WALL: u8 = 0;
pub const CLS_GABLE: u8 = 4;
pub const CLS_PARAPET: u8 = 5;
pub const CLS_ROOF_SLOPE_DEFAULT: u8 = 6;
pub const CLS_CONCRETE: u8 = 8;
pub const CLS_UNDERSIDE: u8 = 9;

pub const STYLE_FLAT: u8 = 0;
pub const STYLE_HIP: u8 = 1;
pub const STYLE_GABLE: u8 = 2;
pub const STYLE_SKILLION: u8 = 3;
/// a secret roof: a low hip (or gable, STYLE_SECRET_GABLE) of sheet hidden behind a parapet on a concrete deck, a box
/// gutter round it (Kobina, 11 Dec 2026; docs/research/houses)
pub const STYLE_SECRET: u8 = 4;
pub const STYLE_SECRET_GABLE: u8 = 5;

/// a secret roof's deck: cast concrete, weathered (linear bytes, as typology.ts CONCRETE_ROOF)
const DECK_RGB: [[u8; 3]; 4] = [[104, 97, 86], [122, 115, 104], [89, 83, 75], [112, 107, 99]];
/// a parapet's thickness (block on edge with its render)
pub const PARAPET_T: f64 = 0.18;
/// how far a secret roof stands up off its deck (the wall plate on a course of block)
pub const SECRET_LIFT: f64 = 0.15;

/// What the builder actually produced for a building (for the fallback statistics).
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Outcome {
    /// the requested pitched roof from the skeleton
    Skeleton = 0,
    /// skeleton, but without the eave overhang
    NoEaves = 1,
    /// a hip where a gable was requested
    HipInstead = 2,
    /// flat roof with a parapet (the last resort for pitched styles, or the requested style)
    Flat = 3,
    /// mono-pitch
    Skillion = 4,
    /// footprint unusable
    Skipped = 5,
    /// a secret roof: the hidden roof behind its parapet (its failures count as Flat)
    Secret = 6,
}

#[derive(Clone, Debug)]
pub struct Bld {
    /// absolute local metres (x east, y north); outer ring CCW, holes CW
    pub rings: Vec<Vec<[f64; 2]>>,
    pub style: u8,
    /// rise / run
    pub pitch: f64,
    pub overhang: f64,
    /// cap on the roof height above the eaves (m); 0 = none
    pub max_rise: f64,
    pub y_base: f64,
    pub y_eave: f64,
    pub y_ground: f64,
    pub parapet: f64,
    pub u_off: f64,
    pub wall_rgb: [u8; 3],
    pub roof_rgb: [u8; 3],
    pub wall_cls: u8,
    pub roof_cls: u8,
    pub typ: u8,
    pub floors: u8,
    pub seed: u8,
    /// outer-ring edge facing the street (255 = none) and the edges shared with a neighbour (bit k = edge k)
    pub front: u8,
    pub party: u16,
    /// the pitched roof's kind (low 4 bits; 0 none) and age (high 4 bits): src/gen/typology.ts roofKindByte. Its slopes
    /// carry them to the shader as aWall [kind, age 0..255, 0, 0] (src/render/materials.ts ROOF_GLSL)
    pub roof_kind: u8,
    /// the roof's parts (Quality.roofParts, roofparts.rs PF_*: fascia, gutters, their colour and profile, downpipes);
    /// read only by the parts pass
    pub parts: u32,
    /// a secret roof's open deck for the water tanks (Kobina, 11 Dec 2026): the side (m) of the square cut out of a back
    /// corner of the hidden roof, the slab left open there (notch_corner); 0 none
    pub tank_deck: f64,
}

#[derive(Default)]
pub struct Mesh {
    pub pos: Vec<f32>,
    pub uv: Vec<f32>,
    pub col: Vec<u8>,
    pub sty: Vec<u8>,
    /// per vertex [segment length (0.25 m units), edge class (0 side, 1 front, 2 party), segment hash, 0]
    pub wall: Vec<u8>,
    /// per vertex [outer-ring edge (255 none: roofs, courtyards, gables), building index low byte, its high nibble |
    /// the chunk's ci & 15 << 4, the chunk's cj & 15 | 128]: the building's openings record for the facade shader
    /// (src/gen/openings.ts, src/render/openings.ts). `cur_open` is what the next vertices get (lib.rs sets the
    /// building's, wall_segments the edge)
    pub open: Vec<u8>,
    pub cur_open: [u8; 4],
    pub idx: Vec<u32>,
}

impl Mesh {
    pub fn clear(&mut self) {
        self.pos.clear();
        self.uv.clear();
        self.col.clear();
        self.sty.clear();
        self.wall.clear();
        self.open.clear();
        self.idx.clear();
    }
    pub fn vertex_count(&self) -> u32 {
        (self.pos.len() / 3) as u32
    }
    #[inline]
    fn vert(&mut self, p: [f64; 3], uv: [f64; 2], rgb: [u8; 3], sty: [u8; 4]) -> u32 {
        self.vert_w(p, uv, rgb, sty, [0; 4])
    }
    #[inline]
    pub(crate) fn vert_w(&mut self, p: [f64; 3], uv: [f64; 2], rgb: [u8; 3], sty: [u8; 4], wall: [u8; 4]) -> u32 {
        let i = self.vertex_count();
        self.pos.extend_from_slice(&[p[0] as f32, p[1] as f32, p[2] as f32]);
        self.uv.extend_from_slice(&[uv[0] as f32, uv[1] as f32]);
        self.col.extend_from_slice(&rgb);
        self.sty.extend_from_slice(&sty);
        self.wall.extend_from_slice(&wall);
        self.open.extend_from_slice(&self.cur_open);
        i
    }
}

#[inline]
fn sub(a: [f64; 2], b: [f64; 2]) -> [f64; 2] {
    [a[0] - b[0], a[1] - b[1]]
}
#[inline]
fn dot(a: [f64; 2], b: [f64; 2]) -> f64 {
    a[0] * b[0] + a[1] * b[1]
}
#[inline]
fn cross(a: [f64; 2], b: [f64; 2]) -> f64 {
    a[0] * b[1] - a[1] * b[0]
}
#[inline]
fn norm(a: [f64; 2]) -> [f64; 2] {
    let l = dot(a, a).sqrt().max(1e-12);
    [a[0] / l, a[1] / l]
}

/// Which way a face must point: up (+y) or along a horizontal direction (three.js axes).
#[derive(Clone, Copy)]
enum Want {
    Up,
    Dir([f64; 3]),
}

pub struct Roofer {
    pub mesh: Mesh,
    pub sk: Skeleton,
    earcut: Earcut<f64>,
    tris: Vec<u32>,
    face: Vec<u32>,
    cur_wall: [u8; 4],
    pub counts: [u32; 7],
    /// the parts pass (roofparts.rs): the same roofs worked out again, their parts emitted in place of the shells
    pub parts_mode: bool,
    /// the building's loggias: holes in its outer walls with recesses behind (cuts.rs; lib.rs BuildingMesher::set_cuts)
    pub cuts: Vec<crate::cuts::Cut>,
    /// the thatch roofs' straw of a parts pass (thatch.rs): a mesh of its own, in the hand-built models' layout
    pub straw: thatch::Straw,
}

impl Default for Roofer {
    fn default() -> Self {
        Self::new()
    }
}

impl Roofer {
    pub fn new() -> Self {
        Roofer {
            mesh: Mesh::default(),
            sk: Skeleton::new(),
            earcut: Earcut::new(),
            tris: Vec::new(),
            face: Vec::new(),
            cur_wall: [0; 4],
            counts: [0; 7],
            parts_mode: false,
            cuts: Vec::new(),
            straw: thatch::Straw::default(),
        }
    }

    pub fn clear(&mut self) {
        self.mesh.clear();
        self.straw.clear();
        self.counts = [0; 7];
    }

    /// Emit one planar polygon (3-D points with uvs) triangulated by earcut over `plane2` coordinates.
    #[allow(clippy::too_many_arguments)]
    fn emit(&mut self, pts: &[[f64; 3]], uvs: &[[f64; 2]], plane2: &[[f64; 2]], holes: &[u32], rgb: [u8; 3], sty: [u8; 4], want: Want) {
        self.tris.clear();
        self.earcut.earcut(plane2.iter().copied(), holes, &mut self.tris);
        if self.tris.is_empty() {
            return;
        }
        let base = self.mesh.vertex_count();
        let wall = self.cur_wall;
        for (p, uv) in pts.iter().zip(uvs) {
            self.mesh.vert_w(*p, *uv, rgb, sty, wall);
        }
        for t in self.tris.chunks_exact(3) {
            let (a, b, c) = (t[0] as usize, t[1] as usize, t[2] as usize);
            let e1 = [pts[b][0] - pts[a][0], pts[b][1] - pts[a][1], pts[b][2] - pts[a][2]];
            let e2 = [pts[c][0] - pts[a][0], pts[c][1] - pts[a][1], pts[c][2] - pts[a][2]];
            let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
            let d = match want {
                Want::Up => n[1],
                Want::Dir(w) => n[0] * w[0] + n[1] * w[1] + n[2] * w[2],
            };
            let (i0, i1, i2) = (base + a as u32, base + b as u32, base + c as u32);
            if d >= 0.0 {
                self.mesh.idx.extend_from_slice(&[i0, i1, i2]);
            } else {
                self.mesh.idx.extend_from_slice(&[i0, i2, i1]);
            }
        }
    }

    /// Add one building. Returns what was built.
    pub fn add(&mut self, b: &Bld) -> Outcome {
        let o = self.add_inner(b);
        self.counts[o as usize] += 1;
        o
    }

    fn add_inner(&mut self, b: &Bld) -> Outcome {
        if b.rings.is_empty() || b.rings[0].len() < 3 {
            return Outcome::Skipped;
        }
        let mark = (self.mesh.pos.len(), self.mesh.uv.len(), self.mesh.col.len(), self.mesh.sty.len(), self.mesh.idx.len(), self.mesh.wall.len(), self.mesh.open.len());
        let rewind = |m: &mut Mesh| {
            m.pos.truncate(mark.0);
            m.uv.truncate(mark.1);
            m.col.truncate(mark.2);
            m.sty.truncate(mark.3);
            m.idx.truncate(mark.4);
            m.wall.truncate(mark.5);
            m.open.truncate(mark.6);
        };
        match b.style {
            STYLE_HIP | STYLE_GABLE => {
                for attempt in 0..3 {
                    let (style, overhang) = match attempt {
                        0 => (b.style, b.overhang),
                        1 => (b.style, 0.0),
                        _ => (STYLE_HIP, 0.0),
                    };
                    if !self.parts_mode {
                        self.walls(b, 0.0);
                    }
                    if self.roof_skeleton(b, style, overhang) {
                        return match attempt {
                            0 => Outcome::Skeleton,
                            1 => Outcome::NoEaves,
                            _ => Outcome::HipInstead,
                        };
                    }
                    rewind(&mut self.mesh);
                }
                if !self.parts_mode {
                    self.walls(b, b.parapet.max(0.5));
                    self.roof_flat(b, b.parapet.max(0.5));
                }
                Outcome::Flat
            }
            STYLE_SKILLION => {
                if self.skillion(b) {
                    Outcome::Skillion
                } else {
                    rewind(&mut self.mesh);
                    if !self.parts_mode {
                        self.walls(b, b.parapet.max(0.5));
                        self.roof_flat(b, b.parapet.max(0.5));
                    }
                    Outcome::Flat
                }
            }
            STYLE_SECRET | STYLE_SECRET_GABLE => {
                let par = b.parapet.max(0.6);
                if self.parts_mode {
                    self.parts_parapet(b, par);
                } else {
                    self.walls(b, par);
                    let deck = DECK_RGB[(b.seed as usize >> 3) & 3];
                    self.roof_flat_as(b, par, CLS_CONCRETE, deck, b.wall_rgb);
                }
                if self.hidden_roof(b, par) {
                    Outcome::Secret
                } else {
                    Outcome::Flat
                }
            }
            _ => {
                if self.parts_mode {
                    self.parts_parapet(b, b.parapet);
                } else {
                    self.walls(b, b.parapet);
                    self.roof_flat(b, b.parapet);
                }
                Outcome::Flat
            }
        }
    }

    /// A secret roof's hidden roof: the outer ring moved in by the parapet and a box gutter's width, a low hip (or gable)
    /// on it standing SECRET_LIFT off the deck, its ridge kept 0.1 m under the parapet's top (capped flat beyond).
    /// In the parts pass its caps and a galvanised box gutter round its eaves. False (nothing emitted) where the footprint
    /// has courtyards or is too small or thin for it.
    fn hidden_roof(&mut self, b: &Bld, par: f64) -> bool {
        let Some((plans, _, rise)) = secret_plans(b, par) else { return false };
        for plan in plans {
            if self.hidden_roof_on(b, plan, rise) {
                return true;
            }
        }
        false
    }

    /// A secret roof's open deck for its tanks, as `add` builds it (the cut is kept only where the hidden roof stands
    /// on the cut plan): the inset ring's cut corner, the unit way back along the edge into it, the unit way along the
    /// edge out of it (the square is corner + s * back + t * along, s and t in 0..side), and the side. Builds nothing.
    pub fn tank_deck_of(&mut self, b: &Bld) -> Option<TankDeck> {
        if b.style != STYLE_SECRET && b.style != STYLE_SECRET_GABLE {
            return None;
        }
        let (mut plans, deck, rise) = secret_plans(b, b.parapet.max(0.6))?;
        let deck = deck?;
        let mark = (self.mesh.pos.len(), self.mesh.uv.len(), self.mesh.col.len(), self.mesh.sty.len(), self.mesh.idx.len(), self.mesh.wall.len(), self.mesh.open.len());
        let ok = self.hidden_roof_on(b, plans.swap_remove(0), rise);
        let m = &mut self.mesh;
        m.pos.truncate(mark.0);
        m.uv.truncate(mark.1);
        m.col.truncate(mark.2);
        m.sty.truncate(mark.3);
        m.idx.truncate(mark.4);
        m.wall.truncate(mark.5);
        m.open.truncate(mark.6);
        ok.then_some(deck)
    }

    fn hidden_roof_on(&mut self, b: &Bld, ring: Vec<[f64; 2]>, rise: f64) -> bool {
        let hb = Bld {
            rings: vec![ring],
            style: if b.style == STYLE_SECRET_GABLE { STYLE_GABLE } else { STYLE_HIP },
            pitch: b.pitch.clamp(0.08, 0.3),
            overhang: 0.0,
            max_rise: rise,
            y_eave: b.y_eave + SECRET_LIFT,
            front: 255,
            party: 0,
            // (the parts: its caps, and a galvanised box gutter round its eaves; no fascia, no downpipes)
            parts: PF_GUTTER | PF_BOX | (3 << 2),
            ..b.clone()
        };
        let ok = self.roof_skeleton(&hb, hb.style, 0.0) || (hb.style == STYLE_GABLE && self.roof_skeleton(&Bld { style: STYLE_HIP, ..hb.clone() }, STYLE_HIP, 0.0));
        if ok && !self.parts_mode {
            // the course of block the wall plate sits on, round under the eaves (no gap under the sheet's edge)
            let sty = Self::sty(b, CLS_PARAPET);
            let r = &hb.rings[0];
            let n = r.len();
            for k in 0..n {
                let (p0, p1) = (r[k], r[(k + 1) % n]);
                let len = ((p1[0] - p0[0]).powi(2) + (p1[1] - p0[1]).powi(2)).sqrt();
                let v = self.mesh.vertex_count();
                self.mesh.vert([p0[0], b.y_eave, -p0[1]], [0.0, 0.0], b.wall_rgb, sty);
                self.mesh.vert([p1[0], b.y_eave, -p1[1]], [len, 0.0], b.wall_rgb, sty);
                self.mesh.vert([p1[0], hb.y_eave, -p1[1]], [len, SECRET_LIFT], b.wall_rgb, sty);
                self.mesh.vert([p0[0], hb.y_eave, -p0[1]], [0.0, SECRET_LIFT], b.wall_rgb, sty);
                // (the ring is counter-clockwise: outward faces wind 0 1 2 seen from outside)
                self.mesh.idx.extend_from_slice(&[v, v + 1, v + 2, v, v + 2, v + 3]);
            }
        }
        ok
    }

    fn sty(b: &Bld, cls: u8) -> [u8; 4] {
        [cls, b.typ, b.floors, b.seed]
    }

    // ------------------------------------------------------------------------------------------ walls
    /// One quad per wall segment (own vertices, so the shader gets the segment length and class): u runs 0..length along
    /// the segment, v is the height above the ground datum. `top` gives the wall-top height at a ring vertex.
    fn wall_segments(&mut self, b: &Bld, ring_index: usize, ring: &[[f64; 2]], top: &dyn Fn([f64; 2]) -> f64) {
        let sty = Self::sty(b, b.wall_cls);
        let n = ring.len();
        for e in 0..n {
            let (p0, p1) = (ring[e], ring[(e + 1) % n]);
            let len = ((p1[0] - p0[0]).powi(2) + (p1[1] - p0[1]).powi(2)).sqrt();
            let class = if ring_index == 0 && e == b.front as usize {
                1
            } else if ring_index == 0 && e < 16 && (b.party >> e) & 1 == 1 {
                2
            } else {
                0
            };
            let hash = ((b.seed as u32).wrapping_mul(31).wrapping_add(e as u32 * 97 + ring_index as u32 * 13) & 255) as u8;
            let attr = [((len * 4.0).round().min(255.0)) as u8, class, hash, 0];
            self.mesh.cur_open[0] = if ring_index == 0 && e < 255 { e as u8 } else { 255 };
            let (t0, t1) = (top(p0), top(p1));
            if ring_index == 0 && self.cuts.iter().any(|c| c.edge as usize == e) {
                // (its loggias: the wall round the holes and the recesses behind, cuts.rs)
                crate::cuts::wall_with_cuts(&mut self.mesh, &self.cuts, e, p0, p1, len, b.y_base, t0, t1, b.y_ground, b.wall_rgb, sty, attr);
                continue;
            }
            let v0 = self.mesh.vert_w([p0[0], b.y_base, -p0[1]], [0.0, b.y_base - b.y_ground], b.wall_rgb, sty, attr);
            let _v1 = self.mesh.vert_w([p0[0], t0, -p0[1]], [0.0, t0 - b.y_ground], b.wall_rgb, sty, attr);
            let _v2 = self.mesh.vert_w([p1[0], b.y_base, -p1[1]], [len, b.y_base - b.y_ground], b.wall_rgb, sty, attr);
            let _v3 = self.mesh.vert_w([p1[0], t1, -p1[1]], [len, t1 - b.y_ground], b.wall_rgb, sty, attr);
            self.mesh.idx.extend_from_slice(&[v0, v0 + 2, v0 + 3, v0, v0 + 3, v0 + 1]);
        }
        self.mesh.cur_open[0] = 255;
    }

    /// Extrude every ring from `y_base` up to the eaves (plus `extra` for parapets).
    fn walls(&mut self, b: &Bld, extra: f64) {
        let top = b.y_eave + extra;
        for (ri, ring) in b.rings.iter().enumerate() {
            self.wall_segments(b, ri, ring, &|_| top);
        }
    }

    // ------------------------------------------------------------------------------------------ flat roof
    fn roof_flat(&mut self, b: &Bld, parapet: f64) {
        self.roof_flat_as(b, parapet, b.roof_cls, b.roof_rgb, b.roof_rgb);
    }

    /// A flat deck of class `cls` and colour `rgb`, its parapet's inner face and cap in `inner`
    fn roof_flat_as(&mut self, b: &Bld, parapet: f64, cls: u8, rgb: [u8; 3], inner_rgb: [u8; 3]) {
        let sty = Self::sty(b, cls);
        // deck
        let mut pts: Vec<[f64; 3]> = Vec::new();
        let mut plane: Vec<[f64; 2]> = Vec::new();
        let mut holes: Vec<u32> = Vec::new();
        for (ri, ring) in b.rings.iter().enumerate() {
            if ri > 0 {
                holes.push(plane.len() as u32);
            }
            for p in ring {
                pts.push([p[0], b.y_eave, -p[1]]);
                plane.push(*p);
            }
        }
        let uvs: Vec<[f64; 2]> = plane.iter().map(|p| [p[0], p[1]]).collect();
        self.emit(&pts, &uvs, &plane, &holes, rgb, sty, Want::Up);
        if parapet <= 0.0 {
            return;
        }
        // inner face and cap of the parapet: an inset ring (0.18 m) when it stays valid, else a thin double-sided wall
        let th = PARAPET_T;
        let psty = Self::sty(b, CLS_PARAPET);
        let top = b.y_eave + parapet;
        for ring in &b.rings {
            let n = ring.len();
            let inset = vec![-th; n];
            let mut inner = Vec::new();
            let ok = offset_ring(ring, &inset, &mut inner);
            if !ok {
                inner = ring.clone();
            }
            let w0 = self.mesh.vertex_count();
            let mut u = 0.0;
            for k in 0..=n {
                let kk = k % n;
                if k > 0 {
                    let p = inner[k - 1];
                    u += ((inner[kk][0] - p[0]).powi(2) + (inner[kk][1] - p[1]).powi(2)).sqrt();
                }
                let (x, y) = (inner[kk][0], inner[kk][1]);
                self.mesh.vert([x, b.y_eave, -y], [u, 0.0], inner_rgb, psty);
                self.mesh.vert([x, top, -y], [u, parapet], inner_rgb, psty);
            }
            // inner faces look into the roof: reverse the winding of the outward quads
            for k in 0..n as u32 {
                let b0 = w0 + 2 * k;
                self.mesh.idx.extend_from_slice(&[b0, b0 + 3, b0 + 2, b0, b0 + 1, b0 + 3]);
            }
            if ok {
                // cap between the outer and inner top edges
                let c0 = self.mesh.vertex_count();
                for k in 0..=n {
                    let kk = k % n;
                    self.mesh.vert([ring[kk][0], top, -ring[kk][1]], [0.0, 0.0], inner_rgb, psty);
                    self.mesh.vert([inner[kk][0], top, -inner[kk][1]], [0.0, 0.0], inner_rgb, psty);
                }
                for k in 0..n as u32 {
                    let a = c0 + 2 * k;
                    self.mesh.idx.extend_from_slice(&[a, a + 2, a + 3, a, a + 3, a + 1]);
                }
            }
        }
    }

    // ------------------------------------------------------------------------------------------ skillion
    fn skillion(&mut self, b: &Bld) -> bool {
        let ring = &b.rings[0];
        let n = ring.len();
        // slope direction: outward normal of the longest outer edge; it rises away from that edge
        let (mut best, mut bl) = (0usize, 0.0);
        for k in 0..n {
            let l = dot(sub(ring[(k + 1) % n], ring[k]), sub(ring[(k + 1) % n], ring[k]));
            if l > bl {
                bl = l;
                best = k;
            }
        }
        let d = norm(sub(ring[(best + 1) % n], ring[best]));
        let nrm = [-d[1], d[0]]; // inward
        let depth = ring.iter().map(|p| dot(sub(*p, ring[best]), nrm)).fold(0.0f64, f64::max);
        if depth < 1.0 {
            return false;
        }
        let rise = (depth * b.pitch).min(if b.max_rise > 0.0 { b.max_rise } else { 3.0 });
        let top_of = |p: [f64; 2]| b.y_eave + rise * (dot(sub(p, ring[best]), nrm) / depth).clamp(0.0, 1.0);
        if self.parts_mode {
            if b.roof_kind & 15 == thatch::KIND_THATCH {
                self.thatch_skillion(b, best, rise, depth);
            } else {
                self.parts_skillion(b, best, &top_of);
            }
            return true;
        }
        // walls with a sloping top
        for (ri, r) in b.rings.iter().enumerate() {
            self.wall_segments(b, ri, r, &top_of);
        }
        if b.roof_kind & 15 == thatch::KIND_THATCH {
            self.thatch_shed_shell(b, best, rise, depth);
            return true;
        }
        let rsty = Self::sty(b, b.roof_cls);
        let mut pts = Vec::new();
        let mut plane = Vec::new();
        let mut uvs = Vec::new();
        let mut holes = Vec::new();
        self.cur_wall = roof_wall(b);
        let slope = (rise / depth).atan().cos().recip();
        for (ri, r) in b.rings.iter().enumerate() {
            if ri > 0 {
                holes.push(plane.len() as u32);
            }
            for p in r {
                pts.push([p[0], top_of(*p), -p[1]]);
                plane.push(*p);
                uvs.push([dot(sub(*p, ring[best]), d), dot(sub(*p, ring[best]), nrm) * slope]);
            }
        }
        self.emit(&pts, &uvs, &plane, &holes, b.roof_rgb, rsty, Want::Up);
        self.cur_wall = [0; 4];
        true
    }

    // ------------------------------------------------------------------------------------------ skeleton roofs
    fn roof_skeleton(&mut self, b: &Bld, style: u8, overhang: f64) -> bool {
        let c = b.rings[0][0];
        // local, sanitised rings
        let mut rings: Vec<Vec<[f64; 2]>> = Vec::with_capacity(b.rings.len());
        for (ri, r) in b.rings.iter().enumerate() {
            let mut out: Vec<[f64; 2]> = Vec::with_capacity(r.len());
            for p in r {
                let q = [p[0] - c[0], p[1] - c[1]];
                if out.last().map_or(true, |l| dot(sub(q, *l), sub(q, *l)) > 1e-4) {
                    out.push(q);
                }
            }
            while out.len() > 1 && dot(sub(out[0], out[out.len() - 1]), sub(out[0], out[out.len() - 1])) <= 1e-4 {
                out.pop();
            }
            if out.len() < 3 {
                if ri == 0 {
                    return false;
                }
                continue;
            }
            rings.push(out);
        }
        // weights: gable ends do not move
        let mut weights: Vec<f64> = Vec::with_capacity(rings.iter().map(|r| r.len()).sum());
        for r in &rings {
            for _ in r {
                weights.push(1.0);
            }
        }
        let mut any_gable = false;
        if style == STYLE_GABLE {
            any_gable = mark_gables(&rings[0], &mut weights[..rings[0].len()]);
        }
        // eaves: offset every ring outward by the overhang, except along gable ends
        let mut eave_rings: Vec<Vec<[f64; 2]>> = Vec::with_capacity(rings.len());
        let mut wi = 0usize;
        for r in &rings {
            let n = r.len();
            let o: Vec<f64> = (0..n).map(|k| if weights[wi + k] == 0.0 { 0.0 } else { overhang }).collect();
            wi += n;
            if overhang > 0.0 {
                let mut out = Vec::new();
                if !offset_ring(r, &o, &mut out) {
                    return false;
                }
                eave_rings.push(out);
            } else {
                eave_rings.push(r.clone());
            }
        }
        let area: f64 = eave_rings.iter().enumerate().map(|(i, r)| if i == 0 { signed_area(r) } else { -signed_area(r).abs() }).sum();
        if area <= 0.5 {
            return false;
        }
        let t_cap = if b.max_rise > 0.0 { b.max_rise / b.pitch } else { f64::INFINITY };
        if !self.sk.compute(&eave_rings, &weights, t_cap) || self.sk.validate(area).is_err() {
            return false;
        }
        let _ = any_gable;
        if self.parts_mode {
            if b.roof_kind & 15 == thatch::KIND_THATCH {
                self.thatch_skeleton(b, &rings, c);
            } else {
                self.parts_skeleton(b, &rings, &eave_rings, &weights, c);
            }
            return true;
        }
        if b.roof_kind & 15 == thatch::KIND_THATCH {
            self.thatch_shell(b, &rings, c);
            return true;
        }
        // faces
        let rsty = Self::sty(b, b.roof_cls);
        let gsty = Self::sty(b, CLS_GABLE);
        let mut face = std::mem::take(&mut self.face);
        let mut pts: Vec<[f64; 3]> = Vec::new();
        let mut uvs: Vec<[f64; 2]> = Vec::new();
        let mut plane: Vec<[f64; 2]> = Vec::new();
        for e in 0..self.sk.edges.len() as u32 {
            let ed = self.sk.edges[e as usize];
            if !self.sk.face(e, &mut face) || face.len() < 3 {
                continue;
            }
            pts.clear();
            uvs.clear();
            plane.clear();
            let vertical = ed.w <= 0.0;
            let slope_k = (ed.w * ed.w + b.pitch * b.pitch).sqrt();
            for &ni in &face {
                let nd = self.sk.nodes[ni as usize];
                let (x, y) = (c[0] + nd.p[0], c[1] + nd.p[1]);
                let h = b.y_eave + nd.t * b.pitch;
                let s = dot(sub(nd.p, ed.p0), ed.d);
                pts.push([x, h, -y]);
                plane.push([s, nd.t]);
                if vertical {
                    uvs.push([s, h - b.y_ground]);
                } else {
                    uvs.push([s, nd.t * slope_k]);
                }
            }
            if vertical {
                // a gable wall: needs the edge's outward direction (three.js axes)
                let out = [-ed.n[0], 0.0, ed.n[1]];
                let len = ((ed.p0[0] - self.sk.nodes[ed.n1 as usize].p[0]).powi(2) + (ed.p0[1] - self.sk.nodes[ed.n1 as usize].p[1]).powi(2)).sqrt();
                self.cur_wall = [((len * 4.0).round().min(255.0)) as u8, 0, b.seed, 0];
                self.emit(&pts, &uvs, &plane, &[], b.wall_rgb, gsty, Want::Dir(out));
                self.cur_wall = [0; 4];
            } else {
                self.cur_wall = roof_wall(b);
                self.emit(&pts, &uvs, &plane, &[], b.roof_rgb, rsty, Want::Up);
                self.cur_wall = [0; 4];
            }
        }
        self.face = face;
        // flat top of a capped hip
        let h_cap = b.y_eave + if t_cap.is_finite() { t_cap * b.pitch } else { 0.0 };
        let plateaus = std::mem::take(&mut self.sk.plateaus);
        for pl in &plateaus {
            pts.clear();
            uvs.clear();
            plane.clear();
            let mut holes: Vec<u32> = Vec::new();
            for (li, l) in std::iter::once(&pl.outer).chain(pl.holes.iter()).enumerate() {
                if li > 0 {
                    holes.push(plane.len() as u32);
                }
                for &ni in l {
                    let nd = self.sk.nodes[ni as usize];
                    let (x, y) = (c[0] + nd.p[0], c[1] + nd.p[1]);
                    pts.push([x, h_cap, -y]);
                    plane.push([x, y]);
                    uvs.push([x, y]);
                }
            }
            // (the sheet or tiles run on over the flat top: it carries the roof's kind as the slopes do)
            self.cur_wall = roof_wall(b);
            self.emit(&pts, &uvs, &plane, &holes, b.roof_rgb, Self::sty(b, flat_class(b.roof_cls)), Want::Up);
            self.cur_wall = [0; 4];
        }
        self.sk.plateaus = plateaus;
        // soffits under the overhang
        if overhang > 0.0 {
            let sosty = Self::sty(b, CLS_UNDERSIDE);
            let mut wi = 0usize;
            for (ri, r) in rings.iter().enumerate() {
                let n = r.len();
                let er = &eave_rings[ri];
                for k in 0..n {
                    if weights[wi + k] == 0.0 {
                        continue;
                    }
                    let k2 = (k + 1) % n;
                    let p = [
                        [c[0] + r[k][0], b.y_eave, -(c[1] + r[k][1])],
                        [c[0] + r[k2][0], b.y_eave, -(c[1] + r[k2][1])],
                        [c[0] + er[k2][0], b.y_eave, -(c[1] + er[k2][1])],
                        [c[0] + er[k][0], b.y_eave, -(c[1] + er[k][1])],
                    ];
                    let uv = [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]];
                    let plane4 = [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]];
                    self.emit(&p, &uv, &plane4, &[], b.wall_rgb, sosty, Want::Dir([0.0, -1.0, 0.0]));
                }
                wi += n;
            }
        }
        true
    }
}

/// A pitched roof's slopes' aWall bytes: [kind, age 0..255, 0, 0], or none
#[inline]
fn roof_wall(b: &Bld) -> [u8; 4] {
    let k = b.roof_kind & 15;
    if k == 0 {
        [0; 4]
    } else {
        [k, (b.roof_kind >> 4) * 17, 0, 0]
    }
}

/// A secret roof's open deck for its tanks (Roofer::tank_deck_of)
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct TankDeck {
    pub corner: [f64; 2],
    pub back: [f64; 2],
    pub along: [f64; 2],
    pub side: f64,
}

/// The rings a secret roof's hidden roof is tried on, in order (the plan with the tanks' deck cut out first, where it
/// fits, then the whole), that deck, and the rise the parapet allows. None where it gets no hidden roof: courtyards, a
/// plan too thin for the inset, a parapet too low.
fn secret_plans(b: &Bld, par: f64) -> Option<(Vec<Vec<[f64; 2]>>, Option<TankDeck>, f64)> {
    if b.rings.len() != 1 {
        return None;
    }
    let rise = par - SECRET_LIFT - 0.1;
    if rise < 0.2 {
        return None;
    }
    let ring = &b.rings[0];
    let n = ring.len();
    let gap = 0.3 + 0.35 * ((b.seed as u32).wrapping_mul(2654435761) >> 24) as f64 / 255.0;
    let mut inner = Vec::new();
    let ok = [gap, 0.25].iter().any(|g| offset_ring(ring, &vec![-(PARAPET_T + g); n], &mut inner) && signed_area(&inner) > 6.0);
    if !ok {
        return None;
    }
    let mut plans = Vec::with_capacity(2);
    let mut deck = None;
    if b.tank_deck > 0.0 {
        if let Some((cut, k)) = notch_corner(&inner, b.tank_deck, (b.seed as usize * 5) % n, b.front as usize) {
            let i = (k + n - 1) % n;
            let back = norm(sub(inner[i], inner[k]));
            let along = norm(sub(inner[(k + 1) % n], inner[k]));
            deck = Some(TankDeck { corner: inner[k], back, along, side: b.tank_deck });
            plans.push(cut);
        }
    }
    plans.push(inner);
    Some((plans, deck, rise))
}

/// A square cut out of a corner of a ring (a secret roof's open deck for its water tanks): at the first corner from
/// `start` (by index, round the ring) that is convex and near square, whose two edges are each longer than `size` +
/// 2 m and neither is the street's (`front`), the ring steps in `size` along both edges: the new ring and the corner's
/// index. None where no corner fits. (The tanks are placed in it through Roofer::tank_deck_of.)
pub fn notch_corner(ring: &[[f64; 2]], size: f64, start: usize, front: usize) -> Option<(Vec<[f64; 2]>, usize)> {
    let n = ring.len();
    for j in 0..n {
        let k = (start + j) % n;
        let i = (k + n - 1) % n;
        if i == front || k == front {
            continue;
        }
        let (ei, ek) = (sub(ring[k], ring[i]), sub(ring[(k + 1) % n], ring[k]));
        let (li, lk) = (dot(ei, ei).sqrt(), dot(ek, ek).sqrt());
        if li < size + 2.0 || lk < size + 2.0 {
            continue;
        }
        let (di, dk) = ([ei[0] / li, ei[1] / li], [ek[0] / lk, ek[1] / lk]);
        if cross(di, dk) < 0.85 {
            continue;
        }
        let a = [ring[k][0] - di[0] * size, ring[k][1] - di[1] * size];
        let c = [ring[k][0] + dk[0] * size, ring[k][1] + dk[1] * size];
        let m = [a[0] + dk[0] * size, a[1] + dk[1] * size];
        if !crate::skeleton::point_in_ring(m, ring) {
            continue;
        }
        let mut out = Vec::with_capacity(n + 2);
        for (q, p) in ring.iter().enumerate() {
            if q == k {
                out.extend_from_slice(&[a, m, c]);
            } else {
                out.push(*p);
            }
        }
        return Some((out, k));
    }
    None
}

/// Plateaus of a capped hip are flat concrete-like tops unless the roof class is already a flat one.
fn flat_class(roof_cls: u8) -> u8 {
    roof_cls
}

/// Mark the gable ends of a footprint with weight 0: edges roughly perpendicular to the ridge axis (the long side of
/// the minimum-area box) whose end vertices are both convex. Returns whether any edge was marked.
pub fn mark_gables(ring: &[[f64; 2]], w: &mut [f64]) -> bool {
    let n = ring.len();
    // minimum-area oriented box over the edge directions
    let mut best = (f64::INFINITY, [1.0, 0.0], 0.0, 0.0);
    for k in 0..n {
        let d = norm(sub(ring[(k + 1) % n], ring[k]));
        let nn = [-d[1], d[0]];
        let (mut lo, mut hi, mut lo2, mut hi2) = (f64::INFINITY, f64::NEG_INFINITY, f64::INFINITY, f64::NEG_INFINITY);
        for p in ring {
            let a = dot(*p, d);
            let c = dot(*p, nn);
            lo = lo.min(a);
            hi = hi.max(a);
            lo2 = lo2.min(c);
            hi2 = hi2.max(c);
        }
        let (e1, e2) = (hi - lo, hi2 - lo2);
        if e1 * e2 < best.0 {
            best = (e1 * e2, d, e1, e2);
        }
    }
    let (_, d, e1, e2) = best;
    let ridge = if e1 >= e2 { d } else { [-d[1], d[0]] };
    let mut any = false;
    for k in 0..n {
        let dk = norm(sub(ring[(k + 1) % n], ring[k]));
        if dot(dk, ridge).abs() > 0.34 {
            continue; // not an end edge
        }
        let dp = norm(sub(ring[k], ring[(k + n - 1) % n]));
        let dn = norm(sub(ring[(k + 2) % n], ring[(k + 1) % n]));
        if cross(dp, dk) > 0.2 && cross(dk, dn) > 0.2 {
            w[k] = 0.0;
            any = true;
        }
    }
    // two neighbouring gable ends would leave a stationary corner: keep the longer
    for k in 0..n {
        let k2 = (k + 1) % n;
        if w[k] == 0.0 && w[k2] == 0.0 {
            let l1 = dot(sub(ring[(k + 1) % n], ring[k]), sub(ring[(k + 1) % n], ring[k]));
            let l2 = dot(sub(ring[(k2 + 1) % n], ring[k2]), sub(ring[(k2 + 1) % n], ring[k2]));
            if l1 >= l2 {
                w[k2] = 1.0;
            } else {
                w[k] = 1.0;
            }
        }
    }
    any
}

/// Offset every edge of a ring (interior on the left) outward by `o[k]` (negative = inward) with mitred corners.
/// False when the result would flip an edge or self-fold.
pub fn offset_ring(ring: &[[f64; 2]], o: &[f64], out: &mut Vec<[f64; 2]>) -> bool {
    let n = ring.len();
    out.clear();
    let mut dirs: Vec<[f64; 2]> = Vec::with_capacity(n);
    for k in 0..n {
        dirs.push(norm(sub(ring[(k + 1) % n], ring[k])));
    }
    for k in 0..n {
        let i = (k + n - 1) % n;
        let (di, dj) = (dirs[i], dirs[k]);
        let (ni, nj) = ([-di[1], di[0]], [-dj[1], dj[0]]);
        let det = cross(ni, nj);
        let (oi, oj) = (o[i], o[k]);
        let mut m = if det.abs() < 1e-3 {
            let a = 0.5 * (oi + oj);
            [ni[0] * a, ni[1] * a]
        } else {
            [(oi * nj[1] - oj * ni[1]) / det, (ni[0] * oj - nj[0] * oi) / det]
        };
        let limit = 3.0 * oi.abs().max(oj.abs());
        let ml = dot(m, m).sqrt();
        if ml > limit && ml > 0.0 {
            m = [m[0] / ml * limit, m[1] / ml * limit];
        }
        out.push([ring[k][0] - m[0], ring[k][1] - m[1]]);
    }
    for k in 0..n {
        let e = sub(out[(k + 1) % n], out[k]);
        if dot(e, dirs[k]) <= 0.02 {
            return false;
        }
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    fn bld(ring: Vec<[f64; 2]>, style: u8) -> Bld {
        Bld {
            rings: vec![ring],
            style,
            pitch: 0.25,
            overhang: 0.3,
            max_rise: 0.0,
            y_base: 0.0,
            y_eave: 3.0,
            y_ground: 0.0,
            parapet: 0.5,
            u_off: 0.0,
            wall_rgb: [200, 200, 190],
            roof_rgb: [140, 80, 60],
            wall_cls: 0,
            roof_cls: 6,
            typ: 1,
            floors: 1,
            seed: 7,
            front: 255,
            party: 0,
            roof_kind: 0,
            parts: 0,
            tank_deck: 0.0,
        }
    }

    fn rect(w: f64, h: f64) -> Vec<[f64; 2]> {
        vec![[100.0, 200.0], [100.0 + w, 200.0], [100.0 + w, 200.0 + h], [100.0, 200.0 + h]]
    }

    fn top_y(m: &Mesh) -> f32 {
        m.pos.chunks_exact(3).map(|p| p[1]).fold(f32::MIN, f32::max)
    }

    /// the parts pass: every part kind where it belongs, nothing NaN, every vertex a trim's, caps on the roof
    fn parts_of(ring: Vec<[f64; 2]>, style: u8, kind: u8, parts: u32) -> Mesh {
        let mut r = Roofer::new();
        r.parts_mode = true;
        let mut b = bld(ring, style);
        b.roof_kind = kind | (8 << 4);
        b.parts = parts;
        r.add(&b);
        std::mem::take(&mut r.mesh)
    }
    fn part_set(m: &Mesh) -> Vec<u8> {
        let mut v: Vec<u8> = m.wall.chunks_exact(4).map(|w| w[2]).collect();
        v.sort();
        v.dedup();
        v
    }

    #[test]
    fn parts_on_a_hip_roof() {
        let all = PF_FASCIA | PF_GUTTER | (3 << 5);
        let m = parts_of(rect(12.0, 8.0), STYLE_HIP, 1, all);
        assert!(m.idx.len() > 0 && m.idx.len() % 3 == 0);
        assert!(m.pos.iter().all(|v| v.is_finite()));
        assert!(m.sty.chunks_exact(4).all(|s| s[0] == CLS_TRIM));
        let parts = part_set(&m);
        for p in [PART_FASCIA, PART_GUTTER, 3, PART_PIPE, PART_CAP] {
            assert!(parts.contains(&p), "part {} missing: {:?}", p, parts);
        }
        // the caps sit on the roof: none above the ridge by more than the crown
        let ridge = 3.0 + (4.0 + 0.3) * 0.25;   // (half the depth with the eaves, at the pitch)
        let cap_top = m.pos.chunks_exact(3).zip(m.wall.chunks_exact(4)).filter(|(_, w)| w[2] == PART_CAP).map(|(p, _)| p[1]).fold(f32::MIN, f32::max);
        assert!((cap_top as f64) > ridge && (cap_top as f64) < ridge + 0.1, "cap top {}", cap_top);
        // the downpipes reach the ground and stand off the walls (x 100..112, -z 200..208)
        let feet = m.pos.chunks_exact(3).zip(m.wall.chunks_exact(4)).filter(|(_, w)| w[2] == PART_PIPE).map(|(p, _)| p[1]).fold(f32::MAX, f32::min);
        assert!(feet > 0.0 && feet < 0.2, "pipe feet {}", feet);
        for (p, w) in m.pos.chunks_exact(3).zip(m.wall.chunks_exact(4)) {
            if w[2] == PART_PIPE && p[1] < 2.0 {
                let (x, y) = (p[0] as f64, -p[2] as f64);
                assert!(!(x > 100.0 && x < 112.0 && y > 200.0 && y < 208.0), "pipe inside the walls at {} {}", x, y);
            }
        }
        // no parts asked: caps only
        let m0 = parts_of(rect(12.0, 8.0), STYLE_HIP, 1, 0);
        assert_eq!(part_set(&m0), vec![PART_CAP]);
    }

    #[test]
    fn parts_on_gables_tiles_and_valleys() {
        // a gable: barge boards (fascia part) up both rakes, a fascia only along the two eaves
        let g = parts_of(rect(12.0, 8.0), STYLE_GABLE, 6, PF_FASCIA);
        let parts = part_set(&g);
        assert!(parts.contains(&PART_RIDGE_TILE) && parts.contains(&PART_FASCIA), "{:?}", parts);
        let rake_top = g.pos.chunks_exact(3).zip(g.wall.chunks_exact(4)).filter(|(_, w)| w[2] == PART_FASCIA).map(|(p, _)| p[1]).fold(f32::MIN, f32::max);
        assert!(rake_top > 3.5, "no barge board up the rake: {}", rake_top);
        // an L: its inner corner makes a valley, flashed
        let l = vec![[0.0, 0.0], [14.0, 0.0], [14.0, 6.0], [6.0, 6.0], [6.0, 12.0], [0.0, 12.0]];
        let m = parts_of(l, STYLE_HIP, 3, PF_FASCIA | PF_GUTTER | (2 << 5));
        assert!(part_set(&m).contains(&PART_FLASHING_PUB), "{:?}", part_set(&m));
        assert!(m.pos.iter().all(|v| v.is_finite()));
        // a mono-pitch: a fascia all round, the gutter on its low side
        let s = parts_of(rect(6.0, 4.0), STYLE_SKILLION, 2, PF_FASCIA | PF_GUTTER | (1 << 5));
        let sp = part_set(&s);
        assert!(sp.contains(&PART_FASCIA) && sp.contains(&PART_GUTTER) && sp.contains(&PART_PIPE), "{:?}", sp);
    }

    /// the fascia and gutters stay at the eave on every footprint: nothing hangs down the walls (an inner corner's
    /// mitre once made a flap down the wall)
    #[test]
    fn parts_stay_at_the_eave() {
        let shapes: Vec<Vec<[f64; 2]>> = vec![
            rect(12.0, 8.0),
            vec![[0.0, 0.0], [14.0, 0.0], [14.0, 6.0], [6.0, 6.0], [6.0, 12.0], [0.0, 12.0]],
            vec![[0.0, 0.0], [10.0, 0.0], [10.0, 4.0], [12.0, 4.0], [12.0, 9.0], [3.0, 9.0], [3.0, 6.0], [0.0, 6.0]],
            vec![[0.0, 0.0], [16.0, 0.0], [16.0, 10.0], [11.0, 10.0], [11.0, 5.0], [5.0, 5.0], [5.0, 10.0], [0.0, 10.0]],
        ];
        for (si, ring) in shapes.into_iter().enumerate() {
            for style in [STYLE_HIP, STYLE_GABLE] {
                let m = parts_of(ring.clone(), style, 3, PF_FASCIA | PF_GUTTER | (2 << 5));
                for (p, w) in m.pos.chunks_exact(3).zip(m.wall.chunks_exact(4)) {
                    let y = p[1] as f64;
                    if w[2] == PART_GUTTER || w[2] == 3 || (w[2] == PART_FASCIA && style == STYLE_HIP) {
                        assert!(y > 3.0 - 0.45 && y < 3.0 + 0.1, "shape {} style {} part {} at y {} ({}, {})", si, style, w[2], y, p[0], -p[2]);
                    }
                }
            }
        }
    }

    /// A secret roof: walls up to the parapet's top, a concrete deck, sheet slopes hidden inside the parapet (ridge
    /// under its top, eaves inside its inner face), on plain, L, thin and courtyard plans; the courtyard and the sliver
    /// keep the deck alone
    #[test]
    fn secret_roof_hides_behind_its_parapet() {
        let l: Vec<[f64; 2]> = vec![[100.0, 200.0], [114.0, 200.0], [114.0, 206.0], [108.0, 206.0], [108.0, 212.0], [100.0, 212.0]];
        for (ring, gable, expect) in [(rect(12.0, 9.0), false, Outcome::Secret), (rect(12.0, 9.0), true, Outcome::Secret), (l.clone(), false, Outcome::Secret),
            (l, true, Outcome::Secret), (rect(30.0, 18.0), false, Outcome::Secret), (rect(12.0, 1.0), false, Outcome::Flat)] {
            let mut b = bld(ring.clone(), if gable { STYLE_SECRET_GABLE } else { STYLE_SECRET });
            b.parapet = 1.2;
            b.pitch = 0.18;
            b.roof_kind = 2 | (5 << 4);
            let mut r = Roofer::new();
            let out = r.add(&b);
            assert_eq!(out, expect, "plan {:?} gable {}", ring, gable);
            let m = &r.mesh;
            assert!(m.idx.iter().all(|&i| i < m.vertex_count()));
            assert!(m.pos.iter().all(|v| v.is_finite()));
            let top = (b.y_eave + b.parapet) as f32;
            assert!((top_y(m) - top).abs() < 1e-3, "nothing above the parapet: {} vs {}", top_y(m), top);
            let (x0, x1) = (ring.iter().map(|p| p[0]).fold(f64::MAX, f64::min), ring.iter().map(|p| p[0]).fold(f64::MIN, f64::max));
            let mut slopes = 0;
            for (k, w) in m.wall.chunks_exact(4).enumerate() {
                let cls = m.sty[k * 4];
                if cls == 6 {
                    slopes += 1;
                    let (x, y) = (m.pos[k * 3] as f64, m.pos[k * 3 + 1] as f64);
                    assert!(x > x0 + PARAPET_T + 0.2 && x < x1 - PARAPET_T - 0.2, "slope vertex outside the parapet at x {}", x);
                    assert!(y >= b.y_eave + SECRET_LIFT - 1e-3 && y <= b.y_eave + b.parapet - 0.1 + 1e-3, "slope vertex at y {}", y);
                    assert_eq!(w[0], 2, "the slopes carry the roof's kind");
                }
                if cls == CLS_CONCRETE {
                    assert!((m.pos[k * 3 + 1] as f64 - b.y_eave).abs() < 1e-3, "the deck at the eave");
                }
            }
            assert_eq!(slopes > 0, expect == Outcome::Secret, "slopes {}", slopes);
        }
        // a courtyard house keeps its deck and parapet only
        let mut b = bld(rect(20.0, 20.0), STYLE_SECRET);
        b.rings.push(vec![[106.0, 206.0], [106.0, 214.0], [114.0, 214.0], [114.0, 206.0]]);
        b.parapet = 1.2;
        let mut r = Roofer::new();
        assert_eq!(r.add(&b), Outcome::Flat);
        assert!(!r.mesh.sty.chunks_exact(4).any(|s| s[0] == 6));
    }

    /// A secret roof with an open deck for the tanks: no slope over the cut-out corner (the deck shows there), the box
    /// gutter runs round the cut, the street's corners are never cut, and a house too small for it keeps its whole roof
    #[test]
    fn secret_roof_tank_deck() {
        let mut b = bld(rect(14.0, 10.0), STYLE_SECRET);
        b.parapet = 1.2;
        b.pitch = 0.18;
        b.roof_kind = 2 | (5 << 4);
        b.tank_deck = 3.0;
        b.seed = 0; // the search starts at corner 0 (100, 200)
        let mut r = Roofer::new();
        assert_eq!(r.add(&b), Outcome::Secret);
        let m = &r.mesh;
        // the cut corner: the inset ring's corner at about (100.18 + gap, 200.18 + gap), cut 3 m along each edge
        let inside_cut = |x: f64, y: f64| x < 100.5 + 3.0 && y < 200.5 + 3.0;
        let mut slopes = 0;
        for k in 0..m.vertex_count() as usize {
            if m.sty[k * 4] != 6 { continue; }
            slopes += 1;
            let (x, y) = (m.pos[k * 3] as f64, -m.pos[k * 3 + 2] as f64);
            assert!(!(inside_cut(x, y) && x < 102.9 && y < 202.9), "slope over the tank deck at {} {}", x, y);
        }
        assert!(slopes > 0);
        // its parts: a box gutter along the cut's two inner edges too
        let mut r = Roofer::new();
        r.parts_mode = true;
        b.parts = 0;
        r.add(&b);
        let along_cut = r.mesh.pos.chunks_exact(3).zip(r.mesh.wall.chunks_exact(4))
            .filter(|(p, w)| w[2] == PART_FLASHING_PUB && (p[0] as f64 - 103.5).abs() < 0.6 && (-p[2] as f64) < 203.0).count();
        assert!(along_cut > 0, "no box gutter along the cut");
        // the street's edge: the corners on it are not cut (front 0, the south wall: corners 0 and 1 skipped)
        let (cut, _) = notch_corner(&rect(14.0, 10.0), 3.0, 0, 0).unwrap();
        assert!(cut.iter().all(|p| p[1] > 209.9 || p[1] < 200.1 || (p[0] - 114.0).abs() < 0.1 || (p[0] - 100.0).abs() < 0.1 || p[1] > 206.9), "{:?}", cut);
        assert!(cut.iter().any(|p| (p[1] - 207.0).abs() < 1e-6), "cut at a back corner: {:?}", cut);
        // too small: the whole roof
        assert!(notch_corner(&rect(6.0, 4.5), 3.0, 0, 255).is_none());
        // where the tanks go: the same corner, the square inside the cut, nothing built by asking
        let mut r = Roofer::new();
        let d = r.tank_deck_of(&b).expect("a tank deck");
        assert_eq!(r.mesh.vertex_count(), 0);
        assert!(d.corner[0] < 101.0 && d.corner[1] < 201.0, "{:?}", d);
        let mid = [d.corner[0] + (d.back[0] + d.along[0]) * d.side * 0.5, d.corner[1] + (d.back[1] + d.along[1]) * d.side * 0.5];
        assert!(mid[0] > d.corner[0] + 1.0 && mid[1] > d.corner[1] + 1.0, "the square lies inside the plan: {:?} {:?}", mid, d);
        b.tank_deck = 0.0;
        assert!(r.tank_deck_of(&b).is_none());
    }

    /// The parts of a parapet: the coping all round (over both faces, on top of the parapet), outlets through it with
    /// their downpipes to the ground, a secret roof's caps and box gutter inside the parapet
    #[test]
    fn parapet_parts() {
        let mut r = Roofer::new();
        r.parts_mode = true;
        let mut b = bld(rect(12.0, 9.0), STYLE_FLAT);
        b.parapet = 0.8;
        b.parts = PF_COPING | (3 << 5);
        r.add(&b);
        let m = std::mem::take(&mut r.mesh);
        assert_eq!(part_set(&m), vec![PART_PIPE, PART_COPING]);
        assert!(m.pos.iter().all(|v| v.is_finite()));
        let top = b.y_eave + b.parapet;
        for (p, w) in m.pos.chunks_exact(3).zip(m.wall.chunks_exact(4)) {
            let (x, y, n) = (p[0] as f64, p[1] as f64, -p[2] as f64);
            if w[2] == PART_COPING {
                assert!(y >= top - 0.031 && y <= top + 0.061, "coping at y {}", y);
                assert!(x > 99.95 && x < 112.05 && n > 199.95 && n < 209.05, "coping inside its 40 mm at {} {}", x, n);
            } else {
                assert!(y >= -0.01 && y <= b.y_eave + 0.11, "pipe at y {}", y);
            }
        }
        // three pipes to the ground
        let feet = m.pos.chunks_exact(3).zip(m.wall.chunks_exact(4)).filter(|(p, w)| w[2] == PART_PIPE && p[1] < 0.2).count();
        assert!(feet >= 3 * 8, "{} pipe vertices at the foot", feet);
        // no coping bit: no coping
        let mut b2 = b.clone();
        b2.parts = 2 << 5;
        r.add(&b2);
        assert_eq!(part_set(&r.mesh), vec![PART_PIPE]);
        // a secret roof: coping, outlets, its hidden roof's caps and a galvanised box gutter (flashing part), all under the
        // parapet's top but the coping
        let mut r = Roofer::new();
        r.parts_mode = true;
        let mut s = bld(rect(12.0, 9.0), STYLE_SECRET);
        s.parapet = 1.2;
        s.pitch = 0.18;
        s.roof_kind = 2 | (5 << 4);
        s.parts = PF_COPING | (2 << 5);
        assert_eq!(r.add(&s), Outcome::Secret);
        let m = std::mem::take(&mut r.mesh);
        let set = part_set(&m);
        for want in [PART_PIPE, PART_CAP, PART_FLASHING_PUB, PART_COPING] {
            assert!(set.contains(&want), "secret roof parts {:?} lack {}", set, want);
        }
        assert!(!set.contains(&PART_FASCIA));
        for (p, w) in m.pos.chunks_exact(3).zip(m.wall.chunks_exact(4)) {
            if w[2] != PART_COPING {
                assert!((p[1] as f64) < s.y_eave + s.parapet - 0.02, "part {} above the parapet at {}", w[2], p[1]);
            }
        }
    }

    /// no fascia or gutter along a wall shared with a neighbour
    #[test]
    fn parts_stop_at_party_walls() {
        let mut r = Roofer::new();
        r.parts_mode = true;
        let mut b = bld(rect(12.0, 8.0), STYLE_HIP);
        b.roof_kind = 1 | (8 << 4);
        b.parts = PF_FASCIA | PF_GUTTER | (2 << 5);
        b.party = 1 << 1;                        // the east wall, x = 112
        r.add(&b);
        let m = std::mem::take(&mut r.mesh);
        for (p, w) in m.pos.chunks_exact(3).zip(m.wall.chunks_exact(4)) {
            if (w[2] == PART_FASCIA || w[2] == PART_GUTTER) && p[0] > 111.9 {
                let y = -p[2] as f64;
                assert!(y < 200.2 || y > 207.8, "eave part along the party wall at {} {}", p[0], y);
            }
        }
    }

    #[test]
    fn hip_gable_flat_build() {
        for (style, expect) in [(STYLE_HIP, Outcome::Skeleton), (STYLE_GABLE, Outcome::Skeleton), (STYLE_FLAT, Outcome::Flat), (STYLE_SKILLION, Outcome::Skillion)] {
            let mut r = Roofer::new();
            let out = r.add(&bld(rect(12.0, 6.0), style));
            assert_eq!(out, expect, "style {}", style);
            assert!(r.mesh.idx.len() >= 12, "style {} has {} indices", style, r.mesh.idx.len());
            assert!(r.mesh.idx.iter().all(|&i| i < r.mesh.vertex_count()));
        }
    }

    /// On every roof slope, whatever the plan's rotation: u runs level along the eave (the shader's ribs run across
    /// it, down the slope) and v runs straight up the slope, both in metres on the roof.
    #[test]
    fn roof_uv_follows_each_slope() {
        for style in [STYLE_HIP, STYLE_GABLE, STYLE_SKILLION] {
            for deg in [0.0f64, 24.0, 61.0] {
                let (sn, cs) = deg.to_radians().sin_cos();
                let ring: Vec<[f64; 2]> = rect(12.0, 7.0).iter().map(|p| [100.0 + (p[0] - 100.0) * cs - (p[1] - 200.0) * sn, 200.0 + (p[0] - 100.0) * sn + (p[1] - 200.0) * cs]).collect();
                let mut b = bld(ring, style);
                b.roof_kind = 1;
                let mut r = Roofer::new();
                r.add(&b);
                let m = &r.mesh;
                let mut n = 0;
                for t in m.idx.chunks_exact(3) {
                    let w = &m.wall[t[0] as usize * 4..t[0] as usize * 4 + 4];
                    if w[0] != 1 { continue; }                      // roof slopes only
                    let p = |i: u32| { let k = i as usize * 3; [m.pos[k] as f64, m.pos[k + 1] as f64, m.pos[k + 2] as f64] };
                    let q = |i: u32| { let k = i as usize * 2; [m.uv[k] as f64, m.uv[k + 1] as f64] };
                    let (p0, p1, p2) = (p(t[0]), p(t[1]), p(t[2]));
                    let (q0, q1, q2) = (q(t[0]), q(t[1]), q(t[2]));
                    // the position's gradient in u and in v (solve the 2x2 of the triangle's edges)
                    let e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
                    let e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
                    let (du1, dv1, du2, dv2) = (q1[0] - q0[0], q1[1] - q0[1], q2[0] - q0[0], q2[1] - q0[1]);
                    let det = du1 * dv2 - du2 * dv1;
                    if det.abs() < 1e-6 { continue; }
                    let dpdu: Vec<f64> = (0..3).map(|k| (e1[k] * dv2 - e2[k] * dv1) / det).collect();
                    let dpdv: Vec<f64> = (0..3).map(|k| (e2[k] * du1 - e1[k] * du2) / det).collect();
                    let len = |v: &[f64]| (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
                    assert!((len(&dpdu) - 1.0).abs() < 0.02, "style {style} {deg} deg: |dp/du| {}", len(&dpdu));
                    assert!(dpdu[1].abs() < 0.02, "style {style} {deg} deg: u not level, dp/du {:?}", dpdu);
                    assert!((len(&dpdv) - 1.0).abs() < 0.02, "style {style} {deg} deg: |dp/dv| {}", len(&dpdv));
                    assert!(dpdv[1] > 0.05, "style {style} {deg} deg: v not up the slope, dp/dv {:?}", dpdv);
                    let dot = dpdu[0] * dpdv[0] + dpdu[1] * dpdv[1] + dpdu[2] * dpdv[2];
                    assert!(dot.abs() < 0.02, "style {style} {deg} deg: u and v not square, {dot}");
                    n += 1;
                }
                assert!(n > 0, "style {style}: no roof triangles");
            }
        }
    }

    #[test]
    fn hip_rises_to_pitch() {
        let mut r = Roofer::new();
        r.add(&bld(rect(12.0, 6.0), STYLE_HIP));
        // eave 3.0, overhang 0.3 -> width 6.6, ridge at t = 3.3, rise 3.3 * 0.25
        let ridge = 3.0 + 3.3 * 0.25;
        assert!((top_y(&r.mesh) as f64 - ridge).abs() < 1e-3, "{}", top_y(&r.mesh));
    }

    #[test]
    fn capped_hip_is_flat_on_top() {
        let mut r = Roofer::new();
        let mut b = bld(rect(30.0, 14.0), STYLE_HIP);
        b.max_rise = 1.2;
        assert_eq!(r.add(&b), Outcome::Skeleton);
        assert!((top_y(&r.mesh) as f64 - 4.2).abs() < 1e-3);
    }

    #[test]
    fn courtyard_roof() {
        let outer = rect(20.0, 20.0);
        let mut hole = vec![[106.0, 206.0], [114.0, 206.0], [114.0, 214.0], [106.0, 214.0]];
        hole.reverse();
        let mut b = bld(outer, STYLE_HIP);
        b.rings.push(hole);
        let mut r = Roofer::new();
        assert_eq!(r.add(&b), Outcome::Skeleton);
    }

    #[test]
    fn triangles_face_up_on_the_roof() {
        let mut r = Roofer::new();
        r.add(&bld(rect(12.0, 6.0), STYLE_HIP));
        let m = &r.mesh;
        // every sloped roof triangle (class 6) has an upward normal
        for t in m.idx.chunks_exact(3) {
            let (a, b, c) = (t[0] as usize, t[1] as usize, t[2] as usize);
            if m.sty[a * 4] != 6 {
                continue;
            }
            let p = |i: usize| [m.pos[i * 3] as f64, m.pos[i * 3 + 1] as f64, m.pos[i * 3 + 2] as f64];
            let (pa, pb, pc) = (p(a), p(b), p(c));
            let e1 = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
            let e2 = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
            let ny = e1[2] * e2[0] - e1[0] * e2[2];
            assert!(ny > 0.0, "roof triangle faces down");
        }
    }
}
