//! Thatch on a house (Kobina, 22 Dec 2026: "add this tatch to the roof types we have"): roof kind 9, picked in the
//! editor's building pane. Near the camera (the roof-parts pass, Quality.roofParts) its straw is a mesh of its own: laid
//! in courses from the eave up, each course's butts standing over the one below with their own cut face, a ragged strip
//! hanging past every row of them, a thick shaggy eave, straw bent over the ridge, the courses running round the hips and
//! swept through the valleys, as the beach bars' (blender/lib/thatch.py, whose measures, texture coordinates and part
//! codes these are). It is written in the hand-built models' vertex layout (src/render/landmarks.ts, finish 70) and drawn
//! by their material, so a house has exactly the bars' straw (src/surface/thatch.ts) and no program of its own.
//!
//! The house's shell stands underneath, LIFT below the straw: that room is what lets a course round a hip without the
//! shell's sharp corner showing. Beyond the parts' range the shell is the roof (thatch_shell.rs: as thick as the straw at
//! its edges, and inside it on every side), its slopes shaded as the same straw seen from afar (src/render/materials.ts,
//! kind 9).
//!
//! Every face of the roof (the skeleton's; a mono-pitch roof is one face) is cut into courses at the same levels, so the
//! courses meet at hips and valleys. A level's row of points comes from one function (`Roof::row`), and a corner's arc from
//! what both its faces know, so the bands of two faces share their end points. Triangles are bounded (MAX_TRIS): columns
//! widen first, then courses past the first rows are laid several at a time (the shader draws their lines).

use super::{dot, norm, offset_ring, sub, Bld, Roofer};
use crate::skeleton::{signed_area, Skeleton, OUTSIDE, PLATEAU};

#[path = "thatch_shell.rs"]
mod shell;
pub use shell::plain_uvs;

/// the roof kind (src/gen/typology.ts RK.thatch)
pub const KIND_THATCH: u8 = 9;

// --- the straw's measures (blender/lib/thatch.py; COURSE is TH_COURSE of src/surface/thatchSize.ts)
const COURSE: f64 = 0.32;
const STEP: f64 = 0.055;
const HANG: f64 = 0.4;
const LAP: f64 = 0.04;
/// where a strip's mesh ends (its v): short of 0, or a pixel on its edge would read the course below
const TIP: f64 = 0.02;
/// a fringe hangs twice as far as a strip: the metres of its v
const LONG: f64 = 2.0 * COURSE;
/// how thick the straw is at an eave (m)
const THICK: f64 = 0.34;
/// how far it stands over the house's shell (m), plumb
const LIFT: f64 = 0.10;
/// how far it runs past a gable's wall (m)
const VERGE: f64 = 0.24;
/// a mono-pitch roof's overhang (its shell has none): at its low edge, its sides, its head
const SHED_OUT: [f64; 3] = [0.36, 0.24, 0.2];
/// a column of the mesh along a course (m), and the most triangles a roof's courses take
const COLUMN: f64 = 1.1;
const COLUMN_MAX: f64 = 4.0;
const MAX_TRIS: f64 = 16000.0;

/// the hand-built models' finish (src/gen/landmark.ts FIN.thatch) and roughness (0.95)
const FINISH: u8 = 70;
const ROUGH: u8 = 242;
/// the parts, as the vertex's metalness tells them (thatch.py PARTS)
const P_SLOPE: u8 = 0;
const P_STRIP: u8 = 64;
/// (the far shell's own, thatch_shell.rs: the straw over a ridge)
const P_CAP: u8 = 60;
const P_FRINGE: u8 = 102;
const P_CUT: u8 = 140;
const P_UNDER: u8 = 191;
/// the straw seen from below, clean (sRGB): redder than the straw's top, since in the city's shade the light is blue and
/// blue on yellow is olive
const UNDER_RGB: [u8; 3] = [0xa8, 0x7b, 0x52];

/// how far from upright an eave's hanging fringe looks (rad)
const HANGS: f64 = 1.37;

const NONE: u32 = u32::MAX;

/// The straw of a mesh's houses, in the hand-built models' layout: position, normal (i8 x 4), uv, colour (sRGB, the finish
/// in its alpha), [roughness, part, occlusion, wear]. three.js axes, relative to `origin` in plan (an f32 kilometres out
/// has lost its centimetres). Empty, and never allocated, while no house has it.
#[derive(Default)]
pub struct Straw {
    pub origin: [f64; 2],
    pub pos: Vec<f32>,
    pub nrm: Vec<f32>,
    pub uv: Vec<f32>,
    pub col: Vec<u8>,
    pub pbr: Vec<u8>,
    pub idx: Vec<u32>,
}

#[derive(Clone, Copy)]
struct Mat {
    rgb: [u8; 3],
    part: u8,
    wear: u8,
}

impl Straw {
    pub fn clear(&mut self) {
        self.pos.clear();
        self.nrm.clear();
        self.uv.clear();
        self.col.clear();
        self.pbr.clear();
        self.idx.clear();
    }
    pub fn vertex_count(&self) -> u32 {
        (self.pos.len() / 3) as u32
    }
    /// the least and the most of its positions
    pub fn bounds(&self) -> [f32; 6] {
        let mut b = [f32::INFINITY, f32::INFINITY, f32::INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY];
        for p in self.pos.chunks_exact(3) {
            for k in 0..3 {
                b[k] = b[k].min(p[k]);
                b[k + 3] = b[k + 3].max(p[k]);
            }
        }
        b
    }
    /// a vertex (z up in, three.js's axes out)
    #[inline]
    fn vert(&mut self, p: [f64; 3], n: [f64; 3], uv: [f64; 2], m: Mat) -> u32 {
        let i = self.vertex_count();
        self.pos.extend_from_slice(&[p[0] as f32, p[2] as f32, -p[1] as f32]);
        let l = 1.0 / dot3(n, n).sqrt().max(1e-12);
        self.nrm.extend_from_slice(&[(n[0] * l) as f32, (n[2] * l) as f32, (-n[1] * l) as f32]);
        self.uv.extend_from_slice(&[uv[0] as f32, uv[1] as f32]);
        self.col.extend_from_slice(&[m.rgb[0], m.rgb[1], m.rgb[2], FINISH]);
        self.pbr.extend_from_slice(&[ROUGH, m.part, 255, m.wear]);
        i
    }
}

#[inline]
fn dot3(a: [f64; 3], b: [f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
#[inline]
fn sub3(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
#[inline]
fn cross3(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
#[inline]
fn lerp(a: f64, b: f64, t: f64) -> f64 {
    a + (b - a) * t
}
#[inline]
fn lerp2(a: [f64; 2], b: [f64; 2], t: f64) -> [f64; 2] {
    [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]
}
/// 0 to 1, by two numbers
#[inline]
fn hash(a: u32, b: u32) -> f64 {
    let mut h = a.wrapping_mul(0x9E37_79B1) ^ b.wrapping_mul(0x85EB_CA77).rotate_left(13);
    h ^= h >> 15;
    h = h.wrapping_mul(0xC2B2_AE3D);
    h ^= h >> 13;
    h = h.wrapping_mul(0x27D4_EB2F);
    h ^= h >> 16;
    h as f64 / u32::MAX as f64
}
/// a smooth noise along a line, -1 to 1
#[inline]
fn wander(x: f64, seed: u32) -> f64 {
    let i = x.floor();
    let f = x - i;
    let f = f * f * (3.0 - 2.0 * f);
    let k = i as i64 as u32;
    lerp(hash(k, seed), hash(k.wrapping_add(1), seed), f) * 2.0 - 1.0
}
/// Where two level directions (unit, out of two edges) both reach one metre out: their miter, no longer than three
#[inline]
fn miter2(a: [f64; 2], b: [f64; 2]) -> [f64; 2] {
    let k = 1.0 / (1.0 + dot(a, b)).max(0.12);
    let m = [(a[0] + b[0]) * k, (a[1] + b[1]) * k];
    let l = dot(m, m).sqrt();
    if l > 3.0 { [m[0] * 3.0 / l, m[1] * 3.0 / l] } else { m }
}
/// a linear byte, times k, as sRGB
fn srgb(c: u8, k: f64) -> u8 {
    let x = (c as f64 / 255.0 * k).clamp(0.0, 1.0);
    let y = if x <= 0.003_130_8 { x * 12.92 } else { 1.055 * x.powf(1.0 / 2.4) - 0.055 };
    (y * 255.0).round() as u8
}

/// What a stretch of a row ends on
#[derive(Clone, Copy, PartialEq, Debug)]
enum End {
    /// nothing of note (a party gable, a mono-pitch roof's outline)
    Free,
    /// the next face: `Roof::corners`
    Corner(u32),
    /// a gable's wall: `Roof::verges`
    Verge(u32),
}

/// One side of a face's outline, in metres along its eave and levels up (a level: a metre in plan up the slope)
#[derive(Clone, Copy)]
struct Seg {
    a: [f64; 2],
    b: [f64; 2],
    end: End,
}

struct Face {
    p0: [f64; 2],
    d: [f64; 2],
    n: [f64; 2],
    seg: Vec<Seg>,
    tmax: f64,
    /// how far its eave stands out of the wall
    ov: f64,
    /// its eave runs into a neighbour's house
    party: bool,
    /// its own stretch of the texture's u
    u0: f64,
    id: u32,
}

/// Two faces' meeting line, from its low end to its high one
struct Corner {
    a: [f64; 2],
    b: [f64; 2],
    ta: f64,
    tb: f64,
    f: [u32; 2],
    /// 1 a hip, -1 a valley, 0 not told yet
    sig: f64,
    /// half the angle between the two faces' ways up, its tangent, the way between them
    beta: f64,
    tan: f64,
    bis: [f64; 2],
    /// how the corner moves in plan with the level
    v: [f64; 2],
    /// two faces back to back: a ridge (or as sharp as one), with straw over it and no rounding
    ridge: bool,
    rho0: f64,
    turns: usize,
    u0: f64,
}

struct Verge {
    /// out of the gable, level
    o: [f64; 2],
}

/// A point of a row: its place, the way out (level; at a sharp corner the miter), along the row, its height, u, and how
/// far this course's hand put it out: up the slope (j) and plumb (h)
#[derive(Clone, Copy, Default)]
struct Col {
    p: [f64; 2],
    out: [f64; 2],
    e: [f64; 3],
    y: f64,
    u: f64,
    j: f64,
    h: f64,
}

/// A row: its points, and where its three stretches (a corner's arc, the straight, the next corner's arc) begin and end
#[derive(Default)]
struct Row {
    c: Vec<Col>,
    cut: [usize; 4],
}

impl Row {
    fn plain(c: Vec<Col>) -> Row {
        let n = c.len();
        Row { c, cut: [0, 0, n, n] }
    }
}

/// How a band's normals stand along one of its rows
#[derive(Clone, Copy)]
enum Lit {
    /// as its own face
    Own,
    /// this far from upright, the way the row looks (rad): bands that meet on a row and are given the same there are lit as
    /// one bent surface, and a roof's edge or ridge has no hard line along it under a low sun
    At(f64),
}

/// A band of a face between two levels, bounded by two of its sides
#[derive(Clone, Copy)]
struct Trap {
    a: f64,
    b: f64,
    l: usize,
    r: usize,
}

#[derive(Default)]
struct Scratch {
    lv: Vec<f64>,
    xs: Vec<(f64, usize)>,
    traps: Vec<Trap>,
    lo: Row,
    hi: Row,
}

struct Roof {
    /// the frame's origin from the straw's
    c: [f64; 2],
    /// the straw's height at level 0, its rise a level, the level it lies flat below (a mono-pitch roof's odd corners)
    y0: f64,
    pitch: f64,
    flat: f64,
    cosa: f64,
    sina: f64,
    sk: f64,
    nc: usize,
    dc: f64,
    column: f64,
    seed: u32,
    slope: Mat,
    strip: Mat,
    fringe: Mat,
    fringe2: Mat,
    cut: Mat,
    butts: Mat,
    under: Mat,
    faces: Vec<Face>,
    corners: Vec<Corner>,
    verges: Vec<Verge>,
}

/// past the wall's top, under the shell's own soffit
const AT_WALL: f64 = -LIFT - 0.018;

impl Roof {
    fn new(b: &Bld, c: [f64; 2], pitch: f64, y0: f64) -> Roof {
        let sk = (1.0 + pitch * pitch).sqrt();
        let wear = (b.roof_kind >> 4) * 17;
        let m = |part: u8, k: f64| Mat { rgb: [srgb(b.roof_rgb[0], k), srgb(b.roof_rgb[1], k), srgb(b.roof_rgb[2], k)], part, wear };
        Roof {
            c,
            y0,
            pitch,
            flat: f64::NEG_INFINITY,
            cosa: 1.0 / sk,
            sina: pitch / sk,
            sk,
            nc: 2,
            dc: COURSE,
            column: COLUMN,
            seed: b.seed as u32 * 7919 + (b.rings[0].len() as u32),
            slope: m(P_SLOPE, 1.0),
            strip: m(P_STRIP, 1.0),
            fringe: m(P_FRINGE, 1.0),
            fringe2: m(P_FRINGE, 0.7),
            cut: m(P_CUT, 0.5),
            butts: m(P_CUT, 1.15),
            under: Mat { rgb: UNDER_RGB, part: P_UNDER, wear: wear.min(102) },
            faces: Vec::new(),
            corners: Vec::new(),
            verges: Vec::new(),
        }
    }

    #[inline]
    fn y(&self, t: f64) -> f64 {
        self.y0 + self.pitch * t.max(self.flat)
    }

    // -------------------------------------------------------------------------------------------- the rows
    /// Where a side of a face crosses a level
    #[inline]
    fn cross(sg: &Seg, t: f64) -> f64 {
        let dt = sg.b[1] - sg.a[1];
        let x = if dt.abs() < 1e-9 { 0.5 } else { ((t - sg.a[1]) / dt).clamp(0.0, 1.0) };
        lerp(sg.a[0], sg.b[0], x)
    }

    /// The bands of a face between two levels, cut again where its outline turns inside them
    fn traps(&self, f: &Face, lo: f64, hi: f64, lv: &mut Vec<f64>, xs: &mut Vec<(f64, usize)>, out: &mut Vec<Trap>) {
        out.clear();
        let hi = hi.min(f.tmax);
        if hi - lo < 1e-4 {
            return;
        }
        lv.clear();
        lv.push(lo);
        for s in &f.seg {
            if s.a[1] > lo + 2e-3 && s.a[1] < hi - 2e-3 {
                lv.push(s.a[1]);
            }
        }
        lv.push(hi);
        lv.sort_unstable_by(f64::total_cmp);
        for w in 1..lv.len() {
            let (a, b) = (lv[w - 1], lv[w]);
            if b - a < 1e-3 {
                continue;
            }
            let m = 0.5 * (a + b);
            xs.clear();
            for (i, s) in f.seg.iter().enumerate() {
                if (s.a[1] > m) != (s.b[1] > m) {
                    xs.push((Self::cross(s, m), i));
                }
            }
            xs.sort_unstable_by(|p, q| p.0.total_cmp(&q.0));
            for p in xs.chunks_exact(2) {
                if p[1].0 - p[0].0 > 5e-3 {
                    out.push(Trap { a, b, l: p[0].1, r: p[1].1 });
                }
            }
        }
    }

    /// How long the stretch of face `fi` is at a level, the one that ends on corner `k`
    fn span(&self, fi: u32, k: u32, t: f64) -> f64 {
        let f = &self.faces[fi as usize];
        let Some((i0, s0)) = f.seg.iter().enumerate().find(|(_, s)| s.end == End::Corner(k) && (s.a[1] > t) != (s.b[1] > t)) else { return 0.0 };
        let u0 = Self::cross(s0, t);
        // (a face's outline runs anticlockwise: a side going up is a right end)
        let right = s0.b[1] > s0.a[1];
        let mut best = f64::INFINITY;
        for (i, s) in f.seg.iter().enumerate() {
            if i == i0 || (s.a[1] > t) == (s.b[1] > t) {
                continue;
            }
            let u = Self::cross(s, t);
            let l = if right { u0 - u } else { u - u0 };
            if l >= 0.0 && l < best {
                best = l;
            }
        }
        if best.is_finite() { best } else { 0.0 }
    }

    /// The radius a corner is rounded with at a level: less towards its ends that are not at the eave, and where the
    /// stretch on either side of it is short, so it comes to nothing where rows part or meet
    fn rho(&self, k: u32, t: f64) -> f64 {
        let c = &self.corners[k as usize];
        if c.turns == 0 {
            return 0.0;
        }
        let mut r = c.rho0.min((c.tb - t) * 1.2);
        if c.ta > 1e-6 {
            r = r.min((t - c.ta) * 1.2);
        }
        if r <= 0.0 {
            return 0.0;
        }
        let e = (c.tb - c.ta) * 1e-3;
        let tt = t.clamp(c.ta + e, c.tb - e);
        for f in c.f {
            r = r.min(0.45 * self.span(f, k, tt) / c.tan);
        }
        r.max(0.0)
    }

    /// This course's hand at a corner: both its faces take the same
    #[inline]
    fn hand_at(&self, k: u32, course: usize) -> (f64, f64) {
        let s = self.seed ^ (course as u32).wrapping_mul(2654435);
        ((hash(k + 11, s) - 0.5) * 0.034, (hash(k + 37, s) - 0.45) * 0.014)
    }

    /// The points of a face's stretch between two of its sides at level `t`, `nn` straight columns, for a course (its
    /// level `tn`: the arcs' u is measured there). `course` NONE: laid dead true.
    #[allow(clippy::too_many_arguments)]
    fn row(&self, fi: usize, l: usize, r: usize, t: f64, tn: f64, nn: usize, course: u32, out: &mut Row) {
        let f = &self.faces[fi];
        let y = self.y(t);
        out.c.clear();
        out.cut[0] = 0;
        let e = [f.d[0], f.d[1], 0.0];
        let back = [-f.n[0], -f.n[1]];
        let at = |u: f64| [f.p0[0] + f.d[0] * u + f.n[0] * t, f.p0[1] + f.d[1] * u + f.n[1] * t];
        // an end: where the straight begins, the hand there, and the way out at a sharp corner
        let mut ends = [(0.0, 0.0, 0.0, back, None::<[f64; 2]>); 2];
        for (q, side) in [l, r].into_iter().enumerate() {
            let sg = &f.seg[side];
            let u = Self::cross(sg, t);
            let to = if q == 0 { 1.0 } else { -1.0 };
            ends[q] = match sg.end {
                End::Free => (u, 0.0, 0.0, back, None),
                End::Verge(v) => {
                    let o = self.verges[v as usize].o;
                    (u - to * VERGE / dot(f.d, o).abs().max(0.4), 0.0, 0.0, miter2(back, o), None)
                }
                End::Corner(k) => {
                    let c = &self.corners[k as usize];
                    let (j, h) = if course == NONE { (0.0, 0.0) } else { self.hand_at(k, course as usize) };
                    let q2 = if c.tb - c.ta < 1e-9 { c.a } else { lerp2(c.a, c.b, ((t - c.ta) / (c.tb - c.ta)).clamp(0.0, 1.0)) };
                    if c.turns == 0 {
                        // (a sharp corner: the row ends on it, both faces going out by the same miter)
                        let v = [-c.v[0], -c.v[1]];
                        let l = dot(v, v).sqrt();
                        let k = if l > 2.5 { 2.5 / l } else { 1.0 };
                        (u, j, h, [v[0] * k, v[1] * k], Some(q2))
                    } else {
                        (u + to * self.rho(k, t) * c.tan, j, h, back, None)
                    }
                }
            };
        }
        // a corner's half arc, from the middle of the corner to this face (or back)
        let arc = |k: u32, left: bool, c: &mut Vec<Col>| {
            let cn = &self.corners[k as usize];
            let (rho, along) = (self.rho(k, t), self.rho(k, tn) * cn.beta);
            let q = lerp2(cn.a, cn.b, ((t - cn.ta) / (cn.tb - cn.ta).max(1e-9)).clamp(0.0, 1.0));
            let (j, h) = if course == NONE { (0.0, 0.0) } else { self.hand_at(k, course as usize) };
            let (sb, cb) = cn.beta.sin_cos();
            for i in 0..=cn.turns {
                let x = i as f64 / cn.turns as f64;
                let phi = if left { 1.0 - x } else { x };
                let (w0, w1) = (((1.0 - phi) * cn.beta).sin() / sb, (phi * cn.beta).sin() / sb);
                let n = [f.n[0] * w0 + cn.bis[0] * w1, f.n[1] * w0 + cn.bis[1] * w1];
                let k = cn.sig * rho;
                c.push(Col {
                    p: [q[0] + k * (cn.bis[0] / cb - n[0]), q[1] + k * (cn.bis[1] / cb - n[1])],
                    out: [-n[0], -n[1]],
                    e: [n[1], -n[0], 0.0],
                    y,
                    u: cn.u0 + if left { along * (2.0 - phi) } else { along * phi },
                    j,
                    h,
                });
            }
        };
        if let End::Corner(k) = f.seg[l].end {
            if self.corners[k as usize].turns > 0 {
                arc(k, true, &mut out.c);
            }
        }
        out.cut[1] = out.c.len();
        let (u0, u1) = (ends[0].0, ends[1].0.max(ends[0].0));
        let seed = self.seed ^ course.wrapping_mul(40503) ^ f.id.wrapping_mul(6151);
        // (an end takes its corner's hand and nothing of the other end's, however short the row: the arc beside it begins there)
        let near = (0.5 * (u1 - u0)).clamp(1e-6, 0.6);
        for i in 0..=nn {
            let u = lerp(u0, u1, i as f64 / nn as f64);
            let (wl, wr) = (if i == nn { 0.0 } else { (1.0 - (u - u0) / near).max(0.0) }, if i == 0 { 0.0 } else { (1.0 - (u1 - u) / near).max(0.0) });
            let (mut j, mut h) = (0.0, 0.0);
            if course != NONE {
                let w = 1.0 - (wl + wr).min(1.0);
                let k = if course == 0 { 0.45 } else { 1.0 };
                j = k * (wander(u * 1.1, seed) * 0.034 * w + ends[0].1 * wl + ends[1].1 * wr);
                h = k * (wander(u * 0.8, seed ^ 0x5bd1) * 0.009 * w + ends[0].2 * wl + ends[1].2 * wr);
            }
            let end = if i == 0 { Some(&ends[0]) } else if i == nn { Some(&ends[1]) } else { None };
            out.c.push(Col { p: end.and_then(|e| e.4).unwrap_or_else(|| at(u)), out: end.map_or(back, |e| e.3), e, y, u: f.u0 + u, j, h });
        }
        out.cut[2] = out.c.len();
        if let End::Corner(k) = f.seg[r].end {
            if self.corners[k as usize].turns > 0 {
                arc(k, false, &mut out.c);
            }
        }
        out.cut[3] = out.c.len();
    }

    /// How many straight columns a stretch takes, by its length at a level (the same for the bands that meet there)
    fn columns(&self, f: &Face, t: &Trap, at: f64) -> usize {
        let l = Self::cross(&f.seg[t.r], at.clamp(t.a, t.b)) - Self::cross(&f.seg[t.l], at.clamp(t.a, t.b));
        ((l / self.column).round() as usize).clamp(1, 400)
    }

    /// A point of a row moved out, up and by its hand
    #[inline]
    fn place(&self, c: &Col, f: [f64; 3]) -> [f64; 3] {
        let j = c.j * f[2];
        let o = f[0] - j * self.cosa;
        [self.c[0] + c.p[0] + c.out[0] * o, self.c[1] + c.p[1] + c.out[1] * o, c.y + f[1] + c.h * f[2] + j * self.sina]
    }

    /// The faces between two rows of as many points, each row moved by [out, up, how much of its hand]; `lo` below `hi`
    /// seen from the side they face. Smooth along the rows.
    fn band(&self, s: &mut Straw, lo: &Row, fl: [f64; 3], hi: &Row, fh: [f64; 3], v: [f64; 2], m: Mat) {
        self.bent(s, lo, fl, hi, fh, v, m, [Lit::Own; 2]);
    }

    /// `band` with its normals told: at its lower row and at its upper one
    #[allow(clippy::too_many_arguments)]
    fn bent(&self, s: &mut Straw, lo: &Row, fl: [f64; 3], hi: &Row, fh: [f64; 3], v: [f64; 2], m: Mat, lit: [Lit; 2]) {
        for q in 0..3 {
            let (i0, i1) = (lo.cut[q], lo.cut[q + 1]);
            if i1 < i0 + 2 {
                continue;
            }
            let base = s.vertex_count();
            let mut was: Option<([f64; 3], [f64; 3])> = None;
            for i in i0..i1 {
                let (cl, ch) = (&lo.c[i], &hi.c[i]);
                let (a, b) = (self.place(cl, fl), self.place(ch, fh));
                let n = cross3(cl.e, sub3(b, a));
                let lean = |l: Lit| match l {
                    Lit::Own => n,
                    Lit::At(a) => { let (x, z) = a.sin_cos(); [cl.e[1] * x, -cl.e[0] * x, z] }
                };
                s.vert(a, lean(lit[0]), [cl.u, v[0]], m);
                s.vert(b, lean(lit[1]), [ch.u, v[1]], m);
                if let Some((a0, b0)) = was {
                    let k = base + 2 * (i - i0) as u32;
                    let area = |p: [f64; 3], q: [f64; 3], r: [f64; 3]| {
                        let c = cross3(sub3(q, p), sub3(r, p));
                        dot3(c, c) > 1e-11
                    };
                    if area(a0, a, b) {
                        s.idx.extend_from_slice(&[k - 2, k, k + 1]);
                    }
                    if area(a0, b, b0) {
                        s.idx.extend_from_slice(&[k - 2, k + 1, k - 1]);
                    }
                }
                was = Some((a, b));
            }
        }
    }

    // -------------------------------------------------------------------------------------------- the courses
    /// The courses' size and the columns' width for a roof this large, and how many courses are laid at a time past the
    /// first rows
    fn budget(&mut self) -> usize {
        let top = self.faces.iter().fold(0.0f64, |m, f| m.max(f.tmax)) * self.sk;
        self.nc = ((top / COURSE).round() as usize).max(2);
        self.dc = top / self.nc as f64;
        let mut area = 0.0;
        for f in &self.faces {
            area += f.seg.iter().map(|s| 0.5 * (s.a[0] * s.b[1] - s.b[0] * s.a[1])).sum::<f64>().abs() * self.sk;
        }
        let corners: f64 = self.corners.iter().map(|c| (c.tb - c.ta) * self.sk / self.dc * (c.turns * 2) as f64 * 6.0).sum();
        let tris = |col: f64| area / self.dc / col * 6.0 + corners;
        self.column = COLUMN;
        if tris(COLUMN) > MAX_TRIS {
            self.column = (area / self.dc * 6.0 / (MAX_TRIS - corners).max(MAX_TRIS * 0.25)).clamp(COLUMN, COLUMN_MAX);
        }
        let t = tris(self.column);
        if t > MAX_TRIS { (t / MAX_TRIS * 1.5).ceil() as usize } else { 1 }
    }

    fn courses(&self, s: &mut Straw, merge: usize, sc: &mut Scratch) {
        let Scratch { lv, xs, traps, lo, hi } = sc;
        for fi in 0..self.faces.len() {
            let f = &self.faces[fi];
            let mut k = 0usize;
            while k < self.nc {
                let s0 = k as f64 * self.dc;
                let t0 = s0 / self.sk;
                if t0 >= f.tmax - 1e-3 {
                    break;
                }
                let many = if merge > 1 && k >= 3 { merge.min(self.nc - k) } else { 1 };
                let t1 = (s0 + many as f64 * self.dc + LAP) / self.sk;
                self.traps(f, t0, t1, lv, xs, traps);
                for t in traps.iter() {
                    let nn = self.columns(f, t, t0);
                    let (fa, fb) = ((t.a - t0) / (t1 - t0), (t.b - t0) / (t1 - t0));
                    let course = if many > 1 { NONE } else { k as u32 };
                    self.row(fi, t.l, t.r, t.a, t0, nn, course, lo);
                    self.row(fi, t.l, t.r, t.b, t0, nn, course, hi);
                    let v = |x: f64| k as f64 + 5e-4 + x * (many as f64 - 2.5e-3);
                    let up = |x: f64| if many > 1 { STEP * 0.6 } else { STEP * (1.0 - x) };
                    // (its hand is in the butts alone: a row in the middle of a course, where the outline turns, lies
                    // dead true, or the two bands that share it would part between their columns)
                    self.band(s, lo, [0.0, up(fa), if t.a == t0 { 1.0 } else { 0.0 }], hi, [0.0, up(fb), 0.0], [v(fa), v(fb)], self.slope);
                    if k > 0 && t.a == t0 && many == 1 {
                        // the butts' own face, down to the course below
                        self.band(s, lo, [-0.015 * self.cosa, 0.015 * self.sina - 0.012, 1.0], lo, [-0.004 * self.cosa, 0.004 * self.sina + STEP - 0.014, 1.0], [k as f64 + 2e-3, k as f64 + 0.17], self.butts);
                    }
                }
                if k > 0 && many == 1 {
                    // the strip that hangs past them: their own straws going on (v 0.4 is the butts), from the course's edge:
                    // begun any higher up it, the course's surface came through the strip in a line of its own
                    let (a, b) = ((s0 - (HANG - TIP) * self.dc) / self.sk, (s0 + 0.004) / self.sk);
                    self.traps(f, a, b, lv, xs, traps);
                    for t in traps.iter() {
                        let nn = self.columns(f, t, t0);
                        let (fa, fb) = ((t.a - a) / (b - a), (t.b - a) / (b - a));
                        self.row(fi, t.l, t.r, t.a, t0, nn, k as u32, lo);
                        self.row(fi, t.l, t.r, t.b, t0, nn, k as u32, hi);
                        let v = |x: f64| k as f64 + TIP + x * (HANG + 0.004 / COURSE - TIP);
                        let up = |x: f64| lerp(STEP * 0.47 + 0.011, STEP + 0.0025, x);
                        let hand = |end: bool| if end { 1.0 } else { 0.0 };
                        self.band(s, lo, [0.0, up(fa), hand(t.a == a)], hi, [0.0, up(fb), hand(t.b == b)], [v(fa), v(fb)], self.strip);
                    }
                }
                k += many;
            }
        }
    }

    // -------------------------------------------------------------------------------------------- the edges
    /// An eave along a row (the straw's top edge at it, STEP over the row): strips bent over it and hanging, two rows
    /// behind them, the cut ends in their shade, and the straw's underside back to the wall (`wall`: the row there)
    fn eave(&self, s: &mut Straw, r: &Row, wall: Option<(&Row, f64)>) {
        let e = STEP;
        // (from the course's own edge, clear of it: out, over, and down)
        let v1 = HANG - 0.044 / LONG;
        // (lit as part of the roof, not as a wall under it: the slope's own way at its top, a little over at its ends)
        let th = self.pitch.atan();
        let (root, bend, tip) = (Lit::At(th), Lit::At(lerp(th, HANGS, 0.2)), Lit::At(lerp(th, HANGS, 0.4)));
        self.bent(s, r, [0.034, e - 0.028, 1.0], r, [-0.004 * self.cosa, e + 0.004 * self.sina + 0.003, 1.0], [v1, HANG + 0.004 / LONG], self.fringe, [bend, root]);
        self.bent(s, r, [0.074, e - 0.223, 1.0], r, [0.034, e - 0.028, 1.0], [TIP, v1], self.fringe, [tip, bend]);
        // (the row behind it from the bend itself, or the sky shows between the two from below)
        self.band(s, r, [0.035, e - 0.33, 1.0], r, [0.022, e - 0.026, 1.0], [71.0 + TIP, 71.0 + TIP + 0.305 / LONG], self.fringe2);
        self.band(s, r, [-0.03, e - 0.42, 1.0], r, [-0.045, e - 0.18, 1.0], [72.0 + TIP, 72.0 + HANG], self.fringe2);
        self.band(s, r, [-0.09, e - THICK, 0.0], r, [-0.02, e - 0.02, 1.0], [0.0, 0.9], self.cut);
        if let Some((w, up)) = wall {
            self.band(s, w, [0.0, up, 0.0], r, [-0.09, e - THICK, 0.0], [1.6, 0.0], self.under);
        }
    }

    /// The edge up a gable, or up a mono-pitch roof's side: the straw's cut ends, a short fringe over them, the
    /// underside back to the wall. `r`: the top edge's row, its courses' steps in each point's `h`.
    fn verge(&self, s: &mut Straw, r: &Row, inside: f64) {
        let v1 = HANG - 0.037 / LONG;
        self.band(s, r, [0.026, -0.026, 1.0], r, [-0.006, 0.004, 1.0], [v1, HANG + 0.006 / LONG], self.fringe);
        self.band(s, r, [0.065, -0.228, 1.0], r, [0.026, -0.026, 1.0], [TIP, v1], self.fringe);
        self.band(s, r, [-0.035, STEP - THICK, 0.0], r, [-0.005, -0.012, 1.0], [0.0, 0.9], self.verge_cut());
        if inside > 0.05 {
            self.band(s, r, [-inside, AT_WALL, 0.0], r, [-0.035, STEP - THICK, 0.0], [0.9, 0.0], self.under);
        }
    }

    /// (a gable's cut ends stand in the light, not under an eave)
    fn verge_cut(&self) -> Mat {
        self.butts
    }

    /// The straw's top edge along a line up a slope (levels `t0` to `t1`), a point at each course's butts and at its head:
    /// their steps in `h`. `at`: the line's place at a level; `down`: the row runs from the top.
    fn steps(&self, t0: f64, t1: f64, at: &dyn Fn(f64) -> [f64; 2], out: [f64; 2], first: [f64; 2], last: [f64; 2], down: bool, u0: f64) -> Row {
        let mut c: Vec<Col> = Vec::with_capacity(2 * self.nc + 4);
        let (pa, pb) = (at(t0), at(t1));
        let l = dot(sub(pb, pa), sub(pb, pa)).sqrt().max(1e-9);
        let rise = self.y(t1) - self.y(t0);
        let k = (l * l + rise * rise).sqrt() * if down { -1.0 } else { 1.0 };
        let e = [(pb[0] - pa[0]) / k, (pb[1] - pa[1]) / k, rise / k];
        let mut push = |t: f64, h: f64| c.push(Col { p: at(t), out, e, y: self.y(t), u: u0 + (t - t0) * self.sk, j: 0.0, h });
        let step = |t: f64| {
            let s = t * self.sk;
            STEP * (1.0 - (s - (s / self.dc + 1e-6).floor() * self.dc).max(0.0) / (self.dc + LAP))
        };
        push(t0, step(t0));
        let top = STEP * LAP / (self.dc + LAP);
        let k0 = (t0 * self.sk / self.dc + 1e-3).floor() as usize + 1;
        for k in k0..=self.nc {
            let t = k as f64 * self.dc / self.sk;
            if t > t1 - 0.01 {
                break;
            }
            push(t, top);
            push(t, STEP);
        }
        push(t1, step(t1 - 1e-4));
        let n = c.len();
        c[0].out = first;
        c[n - 1].out = last;
        if down {
            c.reverse();
        }
        Row::plain(c)
    }

    // -------------------------------------------------------------------------------------------- the ridge
    /// How high the straw's base stands at a place, from the faces round it: the lowest of their planes (over a ridge, a
    /// hip or an apex, the roof's own surface), and by a rounded hip the level whose arc goes through it
    fn under_cap(&self, planes: &[u32], p: [f64; 2]) -> f64 {
        let t = planes.iter().map(|&f| { let f = &self.faces[f as usize]; dot(sub(p, f.p0), f.n) }).fold(f64::INFINITY, f64::min);
        let mut low = t;
        for (k, c) in self.corners.iter().enumerate() {
            if c.turns == 0 || c.sig < 0.0 || !planes.contains(&c.f[0]) || !planes.contains(&c.f[1]) {
                continue;
            }
            let cb = c.beta.cos();
            // (does it stand outside that level's arc)
            let out = |x: f64| {
                let r = self.rho(k as u32, x);
                let q = lerp2(c.a, c.b, ((x - c.ta) / (c.tb - c.ta).max(1e-9)).clamp(0.0, 1.0));
                let w = [p[0] - q[0] - c.bis[0] * r / cb, p[1] - q[1] - c.bis[1] * r / cb];
                let l = dot(w, w).sqrt();
                -dot(w, c.bis) > l * cb && l > r
            };
            if !out(t) {
                continue;
            }
            let (mut a, mut b) = (t - 0.4, t);
            for _ in 0..12 {
                let m = 0.5 * (a + b);
                if out(m) { b = m } else { a = m }
            }
            low = low.min(a);
        }
        self.y0 + self.pitch * low
    }

    /// Straw over a ridge: bent over it both ways, a fringe past its foot. A free end (a hip's head) turns down round it;
    /// at a gable it runs out to the straw's edge and is cut.
    #[allow(clippy::too_many_arguments)]
    fn ridge(&self, s: &mut Straw, k: u32, planes: &[u32], ends: [CapEnd; 2]) {
        let c = &self.corners[k as usize];
        let d = sub(c.b, c.a);
        let l = dot(d, d).sqrt();
        let dir = norm(d);
        let ext = ends.map(|e| match e { CapEnd::Round => 0.0, CapEnd::On(x) | CapEnd::Cut(x, _) => x });
        let (x0, x1) = (-ext[0], l + ext[1]);
        let n = (((x1 - x0) / 0.8).round() as usize).max(1);
        let u0 = c.u0 + CAP_U;
        for (q, side) in [-1.0, 1.0].into_iter().enumerate() {
            // (the right side runs with the ridge, the left against it: the crest on the row's left)
            let g = [-dir[1] * side, dir[0] * side];
            let e = [-dir[0] * side, -dir[1] * side, 0.0];
            let row = |r: usize| -> Row {
                Row::plain((0..=n).map(|i| {
                    let i = if side > 0.0 { n - i } else { i };
                    let f = i as f64 / n as f64;
                    let x = lerp(x0, x1, f) + skew(&ends, dir, g, f) * CAP_R[r];
                    let m = [c.a[0] + dir[0] * x, c.a[1] + dir[1] * x];
                    let (p, y) = self.cap_at(planes, m, g, r, i as f64);
                    Col { p, e, y, u: u0 + x, ..Col::default() }
                }).collect())
            };
            self.cap_bands(s, &[row(0), row(1), row(2), row(3)], q as f64);
        }
        for (q, end) in ends.into_iter().enumerate() {
            let o = if q == 0 { [-dir[0], -dir[1]] } else { dir };
            let node = if q == 0 { c.a } else { c.b };
            match end {
                CapEnd::Round => {
                    const R: usize = 4;
                    let row = |r: usize| -> Row {
                        Row::plain((0..=R).map(|i| {
                            let a = (i as f64 / R as f64 - 0.5) * std::f64::consts::PI;
                            let g = [o[0] * a.cos() - o[1] * a.sin(), o[1] * a.cos() + o[0] * a.sin()];
                            let (p, y) = self.cap_at(planes, node, g, r, if q == 0 { 0.0 } else { n as f64 });
                            Col { p, e: [-g[1], g[0], 0.0], y, u: u0 + 31.0 + a * 0.36, ..Col::default() }
                        }).collect())
                    };
                    self.cap_bands(s, &[row(0), row(1), row(2), row(3)], 2.0);
                }
                CapEnd::Cut(x, sk) => {
                    // the cut end: its outline fanned from under the crest
                    let m = [node[0] + o[0] * x, node[1] + o[1] * x];
                    let g = [-o[1], o[0]];
                    let i = if q == 0 { 0.0 } else { n as f64 };
                    let mut p: Vec<([f64; 2], f64, f64)> = Vec::with_capacity(5);
                    for (sg, r) in [(-1.0, 1), (-1.0, 2), (1.0, 3), (1.0, 2), (1.0, 1)] {
                        let t = sk * sg * CAP_R[r];
                        let (a, y) = self.cap_at(planes, [m[0] + o[0] * t, m[1] + o[1] * t], [g[0] * sg, g[1] * sg], r, i);
                        p.push((a, y, CAP_R[r] * sg));
                    }
                    let foot = p[2].1 - 0.30;
                    let nn = [o[0], o[1], 0.0];
                    let mat = self.verge_cut();
                    let mut put = |q: &([f64; 2], f64, f64)| s.vert([self.c[0] + q.0[0], self.c[1] + q.0[1], q.1], nn, [u0 + 60.0 + q.2, (0.03 + (q.1 - foot) * 2.6).clamp(0.01, 0.95)], mat);
                    let mid = put(&(m, foot, 0.0));
                    let v: Vec<u32> = p.iter().map(&mut put).collect();
                    for w in v.windows(2) {
                        s.idx.extend_from_slice(&[mid, w[1], w[0]]);
                    }
                }
                CapEnd::On(_) => {}
            }
        }
    }

    /// A point of the straw over a ridge or an apex: `g` the level way from the crest, `r` which of CAP_R out along it
    fn cap_at(&self, planes: &[u32], m: [f64; 2], g: [f64; 2], r: usize, i: f64) -> ([f64; 2], f64) {
        let p = [m[0] + g[0] * CAP_R[r], m[1] + g[1] * CAP_R[r]];
        let y = self.under_cap(planes, p);
        let crest = self.under_cap(planes, m) + 0.10 + 0.012 * (3.1 * i).sin();
        (p, match r {
            3 => crest,
            2 => (crest - 0.035).max(y + 0.07),
            1 => y + 0.088,
            _ => y + 0.062,
        })
    }

    fn cap_bands(&self, s: &mut Straw, r: &[Row; 4], q: f64) {
        // (lit as one roll, from the slope's own way at its foot to upright on the crest, so its two sides run into each other;
        // its v stops short of where a course goes dark under the next)
        let (v, z, th) = (CAP_V + q, [0.0; 3], self.pitch.atan());
        let (foot, turn, crest) = (Lit::At(th), Lit::At(th * 0.62), Lit::At(0.0));
        self.bent(s, &r[1], z, &r[2], z, [v + 1e-3, v + 0.33], self.slope, [foot, turn]);
        self.bent(s, &r[2], z, &r[3], z, [v + 0.33, v + 0.48], self.slope, [turn, crest]);
        self.bent(s, &r[0], z, &r[1], [0.0, 0.012, 0.0], [v + TIP, v + HANG], self.fringe, [Lit::At(th + 0.08), foot]);
    }

    /// Where all the slopes meet in a point: the straw gathered in a tuft and bound
    fn tuft(&self, s: &mut Straw, planes: &[u32], at: [f64; 2], t: f64) {
        const N: usize = 12;
        let k = (t / 3.0).clamp(0.7, 1.15);
        let top = self.y(t);
        // [out, up from the apex, v]; the first two follow the slopes
        let prof = [[0.56 * k, 0.062, 91.0], [0.42 * k, 0.09, 91.0], [0.11 * k, 0.15 * k, 91.8], [0.085 * k, 0.25 * k, 92.0], [0.13 * k, 0.37 * k, 92.3], [0.0, 0.5 * k, 92.48]];
        let row = |r: usize| -> Row {
            Row::plain((0..=N).map(|i| {
                let a = i as f64 / N as f64 * std::f64::consts::TAU;
                let g = [a.cos(), a.sin()];
                let p = [at[0] + g[0] * prof[r][0], at[1] + g[1] * prof[r][0]];
                let y = if r < 2 { self.under_cap(planes, p) + prof[r][1] } else { top + prof[r][1] };
                Col { p, e: [-g[1], g[0], 0.0], y, u: a * 0.35, ..Col::default() }
            }).collect())
        };
        let rows: Vec<Row> = (0..prof.len()).map(row).collect();
        let (z, th) = ([0.0; 3], self.pitch.atan());
        // (lit round its turns: each row half way between the bands that meet on it)
        let lean = |r: usize| (rows[r + 1].c[0].y - rows[r].c[0].y).atan2(prof[r][0] - prof[r + 1][0]);
        let at = |r: usize| Lit::At(match r { 0 => th + 0.08, 1 => 0.5 * (th + lean(1)), 5 => 0.35, _ => 0.5 * (lean(r - 1) + lean(r)) });
        self.bent(s, &rows[0], z, &rows[1], [0.0, 0.012, 0.0], [91.0 + TIP, 91.0 + HANG], self.fringe, [at(0), at(1)]);
        for r in 1..prof.len() - 1 {
            self.bent(s, &rows[r], z, &rows[r + 1], z, [prof[r][2] + 1e-3, prof[r + 1][2] - 1e-3], self.slope, [at(r), at(r + 1)]);
        }
    }
}

/// how far out a ridge's straw has its fringe's tips, its foot, the turn of its crest and its crest (m); the course its v is
/// in, and how far its u is from the ridge's
const CAP_R: [f64; 4] = [0.53, 0.36, 0.12, 0.0];
const CAP_V: f64 = 82.0;
const CAP_U: f64 = 7.0;

/// How a ridge's straw ends
#[derive(Clone, Copy, PartialEq, Debug)]
enum CapEnd {
    /// a hip's head: turned down round it
    Round,
    /// it runs on by this much, into the next ridge or a slope
    On(f64),
    /// a gable: out by this much, and cut along the gable (how far it goes on a metre to the left of the way out)
    Cut(f64, f64),
}

/// How far along a ridge a point a metre out from it (`g`) stands, `f` of the way from its low end to its high one: nothing,
/// but at a gable that runs across it at a slant
fn skew(ends: &[CapEnd; 2], dir: [f64; 2], g: [f64; 2], f: f64) -> f64 {
    let at = |e: CapEnd, o: [f64; 2]| match e { CapEnd::Cut(_, s) => s * dot(g, [-o[1], o[0]]), _ => 0.0 };
    lerp(-at(ends[0], [-dir[0], -dir[1]]), at(ends[1], dir), f)
}

/// What stands over the slopes: straw along ridge `k` (a corner) between two ends, or a tuft at a point, its level `t`
enum Over {
    Ridge { k: u32, ends: [CapEnd; 2] },
    Tuft { at: [f64; 2], t: f64 },
}

/// What meets at a node of the skeleton
#[derive(Clone, Copy, Default)]
struct Meet {
    ridge: u8,
    hip: u8,
    valley: u8,
    /// something rises from it
    up: bool,
    /// a gable's top: 1, 2 one shared with a neighbour; and the way out of it
    gable: u8,
    out: [f64; 2],
}

impl Roofer {
    /// A straight-skeleton roof's straw (see `Roofer::parts_skeleton`, in whose place it stands)
    pub(super) fn thatch_skeleton(&mut self, b: &Bld, rings: &[Vec<[f64; 2]>], c: [f64; 2]) {
        let mut s = std::mem::take(&mut self.straw);
        let mut nodes = std::mem::take(&mut self.face);
        let mut roof = Roof::new(b, [c[0] - s.origin[0], c[1] - s.origin[1]], b.pitch, b.y_eave + LIFT);
        let used = read_skeleton(&mut roof, &self.sk, b, rings, &mut nodes);
        if !roof.faces.is_empty() {
            let merge = roof.budget();
            let mut sc = Scratch::default();
            roof.courses(&mut s, merge, &mut sc);
            skeleton_edges(&roof, &mut s, &mut sc);
            skeleton_caps(&roof, &self.sk, &used, &mut |over, planes| match over {
                Over::Ridge { k, ends } => roof.ridge(&mut s, k, planes, ends),
                Over::Tuft { at, t } => roof.tuft(&mut s, planes, at, t),
            });
            // a capped hip's flat top
            for pl in &self.sk.plateaus {
                self.tris.clear();
                let mut pts: Vec<[f64; 2]> = Vec::new();
                let mut holes: Vec<u32> = Vec::new();
                for (i, l) in std::iter::once(&pl.outer).chain(pl.holes.iter()).enumerate() {
                    if i > 0 {
                        holes.push(pts.len() as u32);
                    }
                    pts.extend(l.iter().map(|&n| self.sk.nodes[n as usize].p));
                }
                self.earcut.earcut(pts.iter().copied(), &holes, &mut self.tris);
                let base = s.vertex_count();
                let y = roof.y(self.sk.t_cap) + STEP * 0.5;
                for p in &pts {
                    s.vert([roof.c[0] + p[0], roof.c[1] + p[1], y], [0.0, 0.0, 1.0], [p[0], 300.0 + p[1] / COURSE], roof.slope);
                }
                for t in self.tris.chunks_exact(3) {
                    let (p, q, r) = (pts[t[0] as usize], pts[t[1] as usize], pts[t[2] as usize]);
                    let ccw = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) >= 0.0;
                    s.idx.extend_from_slice(&[base + t[0], base + if ccw { t[1] } else { t[2] }, base + if ccw { t[2] } else { t[1] }]);
                }
            }
        }
        self.face = nodes;
        self.straw = s;
    }

    /// A mono-pitch roof's straw (in place of `Roofer::parts_skillion`): one face over the footprint and past its free
    /// sides, an eave at its low edge, cut edges up its sides, the straw turned down over its head
    pub(super) fn thatch_skillion(&mut self, b: &Bld, best: usize, rise: f64, depth: f64) {
        let ring = &b.rings[0];
        let n = ring.len();
        let mut s = std::mem::take(&mut self.straw);
        let (d, nrm) = shed_frame(ring, best);
        let pitch = rise / depth;
        let (outline, kind) = shed_outline(b, best, SHED_OUT);
        let c = ring[best];
        let low = ring.iter().map(|p| dot(sub(*p, c), nrm)).fold(0.0f64, f64::min);
        let tmin = outline.iter().map(|p| dot(sub(*p, c), nrm)).fold(f64::INFINITY, f64::min);
        let mut roof = Roof::new(b, [c[0] - s.origin[0], c[1] - s.origin[1]], pitch, b.y_eave + LIFT + pitch * tmin);
        if low < -0.3 {
            // (a footprint that runs on below its longest side: the shell lies flat there, and so does the straw)
            roof.flat = -tmin;
        }
        let uv = |p: [f64; 2]| { let q = sub(p, c); [dot(q, d), dot(q, nrm) - tmin] };
        let mut seg: Vec<Seg> = (0..n).map(|k| Seg { a: uv(outline[k]), b: uv(outline[(k + 1) % n]), end: End::Free }).collect();
        for h in &b.rings[1..] {
            seg.extend((0..h.len()).map(|k| Seg { a: uv(h[k]), b: uv(h[(k + 1) % h.len()]), end: End::Free }));
        }
        let tmax = seg.iter().fold(0.0f64, |m, s| m.max(s.a[1]));
        roof.faces.push(Face { p0: [nrm[0] * tmin, nrm[1] * tmin], d, n: nrm, seg, tmax, ov: 0.0, party: false, u0: 0.0, id: 0 });
        let merge = roof.budget();
        let mut sc = Scratch::default();
        roof.courses(&mut s, merge, &mut sc);
        // --- its edges, each by which way it faces; a corner's points go out by the miter of both
        let out_of = |k: usize| { let e = norm(sub(outline[(k + 1) % n], outline[k])); [e[1], -e[0]] };
        for k in 0..n {
            if kind[k] == ShedEdge::Party {
                continue;
            }
            let (a, z) = (sub(outline[k], c), sub(outline[(k + 1) % n], c));
            let o = out_of(k);
            let meet = |q: usize| if kind[q] == ShedEdge::Party { o } else { miter2(o, out_of(q)) };
            let (first, last) = (meet((k + n - 1) % n), meet((k + 1) % n));
            let len = dot(sub(z, a), sub(z, a)).sqrt();
            let (ta, tz) = (dot(a, nrm) - tmin, dot(z, nrm) - tmin);
            let u0 = 40.0 + 40.0 * k as f64;
            if kind[k] == ShedEdge::Side {
                let up = tz > ta;
                let (t0, t1) = if up { (ta, tz) } else { (tz, ta) };
                let at = |t: f64| lerp2(a, z, ((t - ta) / (tz - ta)).clamp(0.0, 1.0));
                let row = roof.steps(t0, t1, &at, o, if up { first } else { last }, if up { last } else { first }, !up, u0);
                roof.verge(&mut s, &row, SHED_OUT[1]);
                continue;
            }
            let nn = ((len / roof.column).round() as usize).max(1);
            let slope3 = [(z[0] - a[0]) / len, (z[1] - a[1]) / len, (roof.y(tz) - roof.y(ta)) / len];
            let row = Row::plain((0..=nn).map(|i| {
                let x = i as f64 / nn as f64;
                Col { p: lerp2(a, z, x), out: if i == 0 { first } else if i == nn { last } else { o }, e: slope3, y: roof.y(lerp(ta, tz, x)), u: u0 + len * x, j: 0.0, h: 0.0 }
            }).collect());
            if kind[k] == ShedEdge::Low {
                // (the wall is SHED_OUT in from the edge, its top that much further up the slope)
                let inner = Row::plain(row.c.iter().map(|c| Col { p: [c.p[0] - c.out[0] * SHED_OUT[0], c.p[1] - c.out[1] * SHED_OUT[0]], ..*c }).collect());
                roof.eave(&mut s, &row, Some((&inner, AT_WALL + pitch * SHED_OUT[0] * -dot(o, nrm))));
            } else {
                roof.head(&mut s, &row, dot(o, nrm));
            }
        }
        self.straw = s;
    }
}

impl Roof {
    /// A mono-pitch roof's top edge: straw bent over it, down the slope one way and hanging over the wall the other
    fn head(&self, s: &mut Straw, r: &Row, lean: f64) {
        let down = |x: f64| -self.pitch * x * lean;
        let v = 86.0;
        // (lit as a ridge's: `up` the crest's lean, a little over the outer side)
        let (th, up) = ((self.pitch * lean).atan(), 0.35);
        self.bent(s, r, [0.10, -0.10, 0.0], r, [0.03, 0.085, 0.0], [v + 1e-3, v + 0.45], self.slope, [Lit::At(1.0), Lit::At(up)]);
        // (seen from the slope: the row turned round)
        let back = Row::plain(r.c.iter().rev().map(|c| Col { e: [-c.e[0], -c.e[1], -c.e[2]], ..*c }).collect());
        self.bent(s, &back, [-0.36, down(0.36) + 0.088, 0.0], &back, [-0.10, down(0.10) + 0.10, 0.0], [v + 1.001, v + 1.33], self.slope, [Lit::At(th), Lit::At(th * 0.5)]);
        self.bent(s, &back, [-0.10, down(0.10) + 0.10, 0.0], &back, [0.03, 0.085, 0.0], [v + 1.33, v + 1.48], self.slope, [Lit::At(th * 0.5), Lit::At(-up)]);
        self.bent(s, &back, [-0.53, down(0.53) + 0.062, 0.0], &back, [-0.36, down(0.36) + 0.10, 0.0], [v + 2.0 + TIP, v + 2.0 + HANG], self.fringe, [Lit::At(th + 0.08), Lit::At(th)]);
        self.bent(s, r, [0.15, -0.32, 0.0], r, [0.10, -0.08, 0.0], [TIP, HANG], self.fringe, [Lit::At(1.25), Lit::At(1.0)]);
        self.band(s, r, [0.02, STEP - THICK, 0.0], r, [0.085, -0.09, 0.0], [0.0, 0.9], self.cut);
        self.band(s, r, [-SHED_OUT[2], AT_WALL - self.pitch * SHED_OUT[2] * lean, 0.0], r, [0.02, STEP - THICK, 0.0], [0.9, 0.0], self.under);
    }
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub(super) enum ShedEdge {
    Low,
    Side,
    Head,
    Party,
}

/// A mono-pitch roof's frame: along its longest edge, and up its slope
fn shed_frame(ring: &[[f64; 2]], best: usize) -> ([f64; 2], [f64; 2]) {
    let d = norm(sub(ring[(best + 1) % ring.len()], ring[best]));
    (d, [-d[1], d[0]])
}

/// The outline a mono-pitch thatch covers (its footprint, out past its free sides) and what each side is
/// (`past`: how far out at the low edge, the sides, the head)
pub(super) fn shed_outline(b: &Bld, best: usize, past: [f64; 3]) -> (Vec<[f64; 2]>, Vec<ShedEdge>) {
    let ring = &b.rings[0];
    let n = ring.len();
    let (_, nrm) = shed_frame(ring, best);
    let kind: Vec<ShedEdge> = (0..n).map(|k| {
        if k < 16 && (b.party >> k) & 1 == 1 {
            return ShedEdge::Party;
        }
        let e = norm(sub(ring[(k + 1) % n], ring[k]));
        let up = dot([e[1], -e[0]], nrm);
        if up < -0.6 { ShedEdge::Low } else if up > 0.6 { ShedEdge::Head } else { ShedEdge::Side }
    }).collect();
    let o: Vec<f64> = kind.iter().map(|k| match k { ShedEdge::Low => past[0], ShedEdge::Side => past[1], ShedEdge::Head => past[2], ShedEdge::Party => 0.0 }).collect();
    let mut out = Vec::new();
    if !offset_ring(ring, &o, &mut out) || signed_area(&out) <= 0.0 {
        out = ring.clone();
    }
    (out, kind)
}

/// The skeleton's faces and the lines they meet on, as the straw needs them. Returns each arc's corner (NONE: not one).
fn read_skeleton(roof: &mut Roof, sk: &Skeleton, b: &Bld, rings: &[Vec<[f64; 2]>], ids: &mut Vec<u32>) -> Vec<u32> {
    let mut by: Vec<(u32, u32, u32)> = sk.arcs.iter().enumerate().map(|(i, a)| (a.a.min(a.b), a.a.max(a.b), i as u32)).collect();
    by.sort_unstable();
    let outer = rings[0].len();
    let party = |e: usize| e < outer && e < 16 && (b.party >> e) & 1 == 1;
    let wall: Vec<[f64; 2]> = rings.iter().flatten().copied().collect();
    let mut corner = vec![NONE; sk.arcs.len()];
    let mut verge = vec![NONE; sk.edges.len()];
    for (e, ed) in sk.edges.iter().enumerate() {
        if ed.w <= 0.0 || !sk.face(e as u32, ids) || ids.len() < 3 {
            continue;
        }
        let fi = roof.faces.len() as u32;
        let pt = |i: u32| { let n = &sk.nodes[i as usize]; [dot(sub(n.p, ed.p0), ed.d), n.t] };
        let m = ids.len();
        let mut seg = Vec::with_capacity(m);
        let mut tmax = 0.0f64;
        for i in 0..m {
            let (na, nb) = (ids[i], ids[(i + 1) % m]);
            let (a, z) = (pt(na), pt(nb));
            tmax = tmax.max(a[1]);
            let key = (na.min(nb), na.max(nb));
            let mut end = End::Free;
            let mut k = by.partition_point(|x| (x.0, x.1) < key);
            while k < by.len() && (by[k].0, by[k].1) == key {
                let ai = by[k].2;
                k += 1;
                let arc = &sk.arcs[ai as usize];
                let other = if arc.fa == e as u32 { arc.fb } else if arc.fb == e as u32 { arc.fa } else { continue };
                if other == OUTSIDE || other == PLATEAU || other == e as u32 {
                    break;
                }
                let oe = &sk.edges[other as usize];
                if oe.w <= 0.0 {
                    if !party(other as usize) {
                        if verge[other as usize] == NONE {
                            verge[other as usize] = roof.verges.len() as u32;
                            roof.verges.push(Verge { o: [-oe.n[0], -oe.n[1]] });
                        }
                        end = End::Verge(verge[other as usize]);
                    }
                    break;
                }
                if corner[ai as usize] == NONE {
                    corner[ai as usize] = roof.corners.len() as u32;
                    roof.corners.push(corner_of(roof.pitch, sk, arc.a, arc.b, ed.n, oe.n, ai));
                }
                let ck = corner[ai as usize];
                let c = &mut roof.corners[ck as usize];
                c.f[if c.f[0] == NONE { 0 } else { 1 }] = fi;
                // (a side going up the face is its right end: a hip where the row gets shorter up the slope)
                let dt = z[1] - a[1];
                if c.sig == 0.0 && dt.abs() > 1e-7 {
                    c.sig = if ((z[0] - a[0]) / dt < 0.0) == (dt > 0.0) { 1.0 } else { -1.0 };
                }
                end = End::Corner(ck);
                break;
            }
            seg.push(Seg { a, b: z, end });
        }
        let ov = if e < wall.len() { dot(sub(wall[e], ed.p0), ed.n).max(0.0) } else { 0.0 };
        roof.faces.push(Face { p0: ed.p0, d: ed.d, n: ed.n, seg, tmax, ov, party: party(e), u0: (e as f64 * 40.0) % 2000.0, id: e as u32 });
    }
    // (a corner one of whose faces came to nothing is no corner)
    let faces = &roof.faces;
    for c in &mut roof.corners {
        let ov = c.f.iter().filter(|&&f| f != NONE).fold(f64::INFINITY, |m, &f| m.min(faces[f as usize].ov));
        c.finish(roof.pitch, ov);
    }
    corner
}

fn corner_of(_pitch: f64, sk: &Skeleton, a: u32, b: u32, na: [f64; 2], nb: [f64; 2], id: u32) -> Corner {
    let (mut p, mut q) = (sk.nodes[a as usize], sk.nodes[b as usize]);
    if p.t > q.t {
        std::mem::swap(&mut p, &mut q);
    }
    let c = dot(na, nb).clamp(-1.0, 1.0);
    let beta = 0.5 * c.acos();
    let k = 1.0 / (1.0 + c).max(0.02);
    Corner {
        a: p.p,
        b: q.p,
        ta: p.t,
        tb: q.t,
        f: [NONE; 2],
        sig: 0.0,
        beta,
        tan: beta.tan().min(50.0),
        bis: norm([na[0] + nb[0], na[1] + nb[1]]),
        v: [(na[0] + nb[0]) * k, (na[1] + nb[1]) * k],
        ridge: c < -0.5,
        rho0: 0.0,
        turns: 0,
        u0: 3000.0 + (id as f64 * 9.0) % 1000.0,
    }
}

impl Corner {
    /// Its rounding, once it is known what it is
    fn finish(&mut self, pitch: f64, ov: f64) {
        self.ridge &= self.sig >= 0.0;
        if self.ridge || self.sig == 0.0 || self.f[1] == NONE || self.beta < 0.05 || self.beta > 1.35 {
            return;
        }
        // a hip rounded inward falls below the straw's own lift over the shell by pitch x radius x (1 - cos beta): that
        // may take all of it but a finger's width. A valley filled rises, so only its look bounds it.
        let cb = self.beta.cos();
        self.rho0 = if self.sig > 0.0 { ((LIFT - 0.022) / (pitch.max(0.05) * (1.0 - cb))).min(0.75) } else { 0.6 };
        if ov < 0.12 {
            // (no eave: the wall's own corner stands there)
            self.rho0 = self.rho0.min(0.05 * cb / (1.0 - cb));
        }
        self.turns = ((self.beta / 0.40).ceil() as usize).clamp(1, 3);
    }
}

/// The eaves and the gables' edges of a skeleton roof
fn skeleton_edges(roof: &Roof, s: &mut Straw, sc: &mut Scratch) {
    let Scratch { lv, xs, traps, lo, hi } = sc;
    for (fi, f) in roof.faces.iter().enumerate() {
        roof.traps(f, 0.0, 0.05, lv, xs, traps);
        for t in traps.iter().filter(|t| t.a == 0.0) {
            if f.party {
                break;
            }
            let nn = roof.columns(f, t, 0.0);
            roof.row(fi, t.l, t.r, 0.0, 0.0, nn, 0, lo);
            let mut inner = false;
            if f.ov > 0.12 {
                // the same row at the wall: a corner's points all at the wall's own corner
                roof.row(fi, t.l, t.r, 0.0, 0.0, nn, NONE, hi);
                let end = |side: usize| match f.seg[side].end { End::Corner(k) => Some(&roof.corners[k as usize]), _ => None };
                let (cl, cr) = (end(t.l), end(t.r));
                let (u0, u1) = (Roof::cross(&f.seg[t.l], 0.0), Roof::cross(&f.seg[t.r], 0.0));
                let at_wall = |c: &Corner| [c.a[0] + c.v[0] * f.ov, c.a[1] + c.v[1] * f.ov];
                let lim = |c: Option<&Corner>| c.map_or(f64::NEG_INFINITY, |c| c.sig * c.tan * f.ov);
                let (a, z) = (u0 + lim(cl), u1 - lim(cr));
                for i in 0..hi.c.len() {
                    let c = &mut hi.c[i];
                    c.p = if i < hi.cut[1] {
                        at_wall(cl.unwrap())
                    } else if i >= hi.cut[2] {
                        at_wall(cr.unwrap())
                    } else {
                        let u = c.u - f.u0;
                        let u = if a < z { u.clamp(a, z) } else { 0.5 * (a + z) };
                        [f.p0[0] + f.d[0] * u + f.n[0] * f.ov, f.p0[1] + f.d[1] * u + f.n[1] * f.ov]
                    };
                }
                inner = true;
            }
            roof.eave(s, lo, if inner { Some((&*hi, AT_WALL)) } else { None });
        }
        // up its gables
        for (i, sg) in f.seg.iter().enumerate() {
            let End::Verge(v) = sg.end else { continue };
            if (sg.b[1] - sg.a[1]).abs() < 0.05 {
                continue;
            }
            let o = roof.verges[v as usize].o;
            // (a side going up the face is its right end; the gable's own row runs with the wall, so down on the left)
            let right = sg.b[1] > sg.a[1];
            let ext = VERGE / dot(f.d, o).abs().max(0.4) * if right { 1.0 } else { -1.0 };
            let (t0, t1) = if right { (sg.a[1], sg.b[1]) } else { (sg.b[1], sg.a[1]) };
            let at = |t: f64| {
                let u = Roof::cross(sg, t) + ext;
                [f.p0[0] + f.d[0] * u + f.n[0] * t, f.p0[1] + f.d[1] * u + f.n[1] * t]
            };
            let first = if t0 < 1e-6 { miter2([-f.n[0], -f.n[1]], o) } else { o };
            let row = roof.steps(t0, t1, &at, o, first, o, !right, 5000.0 + (f.id as f64 * 60.0 + i as f64 * 20.0) % 1000.0);
            roof.verge(s, &row, VERGE);
            // past the wall's corner the eave runs on under it: its end, from the straw's underside up to the edge's
            let up = STEP - THICK;
            if t0 < 1e-6 && f.ov > 0.12 && roof.pitch * f.ov + up > AT_WALL + 0.005 {
                let y = roof.y(0.0);
                let shape = [[0.035, roof.pitch * 0.035 + up], [0.09, up], [f.ov, AT_WALL], [f.ov, roof.pitch * f.ov + up]];
                let base = s.vertex_count();
                for q in shape {
                    let p = at(q[0].min(t1));
                    s.vert([roof.c[0] + p[0] - o[0] * 0.035, roof.c[1] + p[1] - o[1] * 0.035, y + q[1]], [o[0], o[1], 0.0], [row.c[0].u + q[0], (0.05 + (q[1] - up) * 2.6).clamp(0.02, 0.95)], roof.verge_cut());
                }
                // (the corners run along the wall from the eave: anticlockwise from outside on a right side)
                for t in [[0, 1, 2], [0, 2, 3]] {
                    let t = if right { t } else { [t[0], t[2], t[1]] };
                    s.idx.extend(t.iter().map(|k| base + k));
                }
            }
        }
    }
}

/// What stands over a skeleton roof's ridges and at its points: each with the faces round it
fn skeleton_caps(roof: &Roof, sk: &Skeleton, corner: &[u32], put: &mut dyn FnMut(Over, &[u32])) {
    // (nodes a hand apart are one point: a round house's slopes do not all end on the same millimetre)
    let mut one: Vec<u32> = (0..sk.nodes.len() as u32).collect();
    let small = |arc: &crate::skeleton::Arc| {
        let (a, b) = (&sk.nodes[arc.a as usize], &sk.nodes[arc.b as usize]);
        a.t > 0.4 && b.t > 0.4 && (a.t - b.t).abs() < 0.05 && dot(sub(a.p, b.p), sub(a.p, b.p)) < 0.0025
    };
    for _ in 0..8 {
        let mut same = true;
        for arc in sk.arcs.iter().filter(|a| small(a)) {
            let (a, b) = (one[arc.a as usize], one[arc.b as usize]);
            if a != b {
                (one[arc.a as usize], one[arc.b as usize], same) = (a.min(b), a.min(b), false);
            }
        }
        if same {
            break;
        }
    }
    let mut at = vec![Meet::default(); sk.nodes.len()];
    let gable = |e: u32| e != OUTSIDE && e != PLATEAU && sk.edges[e as usize].w <= 0.0;
    for (ai, arc) in sk.arcs.iter().enumerate() {
        if small(arc) {
            continue;
        }
        let (ta, tb) = (sk.nodes[arc.a as usize].t, sk.nodes[arc.b as usize].t);
        let (low, high) = if ta <= tb { (one[arc.a as usize], one[arc.b as usize]) } else { (one[arc.b as usize], one[arc.a as usize]) };
        if (tb - ta).abs() > 1e-3 {
            at[low as usize].up = true;
        }
        if arc.fa != OUTSIDE && arc.fb != OUTSIDE && gable(arc.fa) != gable(arc.fb) {
            let g = if gable(arc.fa) { arc.fa } else { arc.fb };
            let e = &sk.edges[g as usize];
            let m = &mut at[high as usize];
            // (one that has no edge of straw is shared with a neighbour)
            let shared = !roof.verges.iter().any(|v| dot(v.o, e.n) < -0.9999);
            m.gable = if shared { 2 } else { 1 };
            m.out = [-e.n[0], -e.n[1]];
        }
        if corner[ai] == NONE {
            continue;
        }
        let c = &roof.corners[corner[ai] as usize];
        for n in [arc.a, arc.b] {
            let m = &mut at[one[n as usize] as usize];
            if c.ridge { m.ridge += 1 } else if c.sig < 0.0 { m.valley += 1 } else { m.hip += 1 }
        }
    }
    let round = |n: u32, out: &mut Vec<u32>| {
        for (ai, arc) in sk.arcs.iter().enumerate() {
            if (one[arc.a as usize] == n || one[arc.b as usize] == n) && corner[ai] != NONE {
                for f in roof.corners[corner[ai] as usize].f {
                    if f != NONE && !out.contains(&f) {
                        out.push(f);
                    }
                }
            }
        }
    };
    let mut planes: Vec<u32> = Vec::new();
    for (ai, arc) in sk.arcs.iter().enumerate() {
        if corner[ai] == NONE {
            continue;
        }
        let c = &roof.corners[corner[ai] as usize];
        if !c.ridge || c.f[1] == NONE || dot(sub(c.b, c.a), sub(c.b, c.a)) < 4e-4 {
            continue;
        }
        let (low, high) = if sk.nodes[arc.a as usize].t <= sk.nodes[arc.b as usize].t { (arc.a, arc.b) } else { (arc.b, arc.a) };
        let (low, high) = (one[low as usize], one[high as usize]);
        let dir = norm(sub(c.b, c.a));
        planes.clear();
        planes.extend_from_slice(&c.f);
        let ends = [(low, [-dir[0], -dir[1]]), (high, dir)].map(|(n, o)| {
            let m = &at[n as usize];
            if sk.nodes[n as usize].t < 1e-6 {
                CapEnd::On(0.0)
            } else if m.gable == 1 {
                let d = dot(o, m.out).max(0.4);
                CapEnd::Cut(VERGE / d + 0.02, (-dot([-o[1], o[0]], m.out) / d).clamp(-1.2, 1.2))
            } else if m.gable == 2 {
                CapEnd::On(0.0)
            } else if m.valley > 0 {
                CapEnd::On(0.25)
            } else if m.ridge > 1 {
                CapEnd::On(0.06)
            } else {
                CapEnd::Round
            }
        });
        for (q, n) in [low, high].into_iter().enumerate() {
            if ends[q] == CapEnd::Round {
                round(n, &mut planes);
            }
        }
        put(Over::Ridge { k: corner[ai], ends }, &planes);
    }
    for (n, m) in at.iter().enumerate() {
        let nd = &sk.nodes[n];
        if m.up || m.ridge > 0 || m.valley > 0 || m.gable > 0 || m.hip < 3 || nd.t < 0.4 || nd.t >= sk.t_cap - 1e-6 {
            continue;
        }
        planes.clear();
        round(n as u32, &mut planes);
        put(Over::Tuft { at: nd.p, t: nd.t }, &planes);
    }
}

#[cfg(test)]
mod tests {
    use super::super::{STYLE_GABLE, STYLE_HIP, STYLE_SKILLION};
    use super::*;

    fn bld(rings: Vec<Vec<[f64; 2]>>, style: u8, pitch: f64) -> Bld {
        Bld {
            rings, style, pitch, overhang: 0.5, max_rise: 0.0, y_base: 0.0, y_eave: 3.0, y_ground: 0.0, parapet: 0.5, u_off: 0.0,
            wall_rgb: [200, 200, 190], roof_rgb: [90, 60, 26], wall_cls: 0, roof_cls: 6, typ: 1, floors: 1, seed: 7, front: 255, party: 0,
            roof_kind: 9 | (6 << 4), parts: 0, tank_deck: 0.0,
        }
    }
    pub(crate) fn plans() -> Vec<(&'static str, Vec<Vec<[f64; 2]>>)> {
        let turn = |r: Vec<[f64; 2]>, a: f64| r.into_iter().map(|p| [p[0] * a.cos() - p[1] * a.sin() + 1200.0, p[0] * a.sin() + p[1] * a.cos() - 800.0]).collect::<Vec<_>>();
        vec![
            ("rect", vec![turn(vec![[0.0, 0.0], [12.0, 0.0], [12.0, 8.0], [0.0, 8.0]], 0.3)]),
            ("square", vec![turn(vec![[0.0, 0.0], [8.0, 0.0], [8.0, 8.0], [0.0, 8.0]], 0.0)]),
            ("nearly square", vec![turn(vec![[0.0, 0.0], [8.05, 0.1], [8.0, 8.0], [-0.1, 7.9]], 1.0)]),
            ("ell", vec![turn(vec![[0.0, 0.0], [14.0, 0.0], [14.0, 6.0], [6.0, 6.0], [6.0, 13.0], [0.0, 13.0]], -0.4)]),
            ("tee", vec![turn(vec![[0.0, 0.0], [16.0, 0.0], [16.0, 7.0], [10.0, 7.0], [10.0, 12.0], [5.5, 12.0], [5.5, 7.0], [0.0, 7.0]], 0.9)]),
            ("odd", vec![turn(vec![[0.0, 0.0], [9.0, -1.0], [13.0, 3.0], [12.0, 9.0], [7.5, 9.4], [7.0, 11.0], [1.0, 10.0]], 0.2)]),
            ("trapezoid", vec![turn(vec![[0.0, 0.0], [15.0, 0.0], [13.0, 6.0], [1.0, 9.0]], 0.0)]),
            ("jog", vec![turn(vec![[0.0, 0.0], [10.0, 0.0], [10.0, 0.4], [12.0, 0.4], [12.0, 8.0], [0.0, 8.0]], 0.0)]),
            ("court", vec![turn(vec![[0.0, 0.0], [20.0, 0.0], [20.0, 18.0], [0.0, 18.0]], 0.0), turn(vec![[7.0, 7.0], [7.0, 11.0], [13.0, 11.0], [13.0, 7.0]], 0.0)]),
            ("round", vec![turn((0..14).map(|i| { let a = i as f64 / 14.0 * std::f64::consts::TAU; [5.0 * a.cos(), 5.0 * a.sin()] }).collect(), 0.0)]),
            ("hall", vec![turn(vec![[0.0, 0.0], [70.0, 0.0], [70.0, 45.0], [0.0, 45.0]], 0.1)]),
        ]
    }

    /// The highest of a mesh's faces of some classes over a place (three.js axes)
    fn over(pos: &[f32], idx: &[u32], keep: &dyn Fn(usize) -> bool, x: f32, z: f32) -> Option<f32> {
        let mut best: Option<f32> = None;
        for t in idx.chunks_exact(3) {
            if !keep(t[0] as usize) {
                continue;
            }
            let p = |k: usize| { let i = t[k] as usize * 3; [pos[i], pos[i + 1], pos[i + 2]] };
            let (a, b, c) = (p(0), p(1), p(2));
            let d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
            if d.abs() < 1e-9 {
                continue;
            }
            let u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d;
            let v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
            // (a tenth of a millimetre either way: the shell's f32 places, a kilometre out)
            if u < -2e-3 || v < -2e-3 || u + v > 1.002 {
                continue;
            }
            let y = u * a[1] + v * b[1] + (1.0 - u - v) * c[1];
            best = Some(best.map_or(y, |q: f32| q.max(y)));
        }
        best
    }

    #[test]
    fn straw_is_sound() {
        for (name, rings) in plans() {
            for (style, pitch) in [(STYLE_HIP, 0.8), (STYLE_GABLE, 0.8), (STYLE_HIP, 0.5), (STYLE_SKILLION, 0.25)] {
                let b = bld(rings.clone(), style, pitch);
                let mut parts = Roofer::new();
                parts.parts_mode = true;
                parts.straw.origin = [1200.0, -800.0];
                let how = parts.add(&b);
                let s = &parts.straw;
                assert!(parts.mesh.idx.is_empty(), "{name}: parts beside the straw");
                assert!(!s.idx.is_empty(), "{name} {style}: no straw ({how:?})");
                assert!(s.pos.iter().chain(&s.uv).all(|v| v.is_finite()), "{name}: a wild number");
                assert_eq!(s.pos.len() / 3, s.uv.len() / 2);
                assert_eq!(s.pos.len() / 3, s.col.len() / 4);
                assert_eq!(s.pos.len() / 3, s.pbr.len() / 4);
                assert_eq!(s.pos.len(), s.nrm.len());
                let n = s.vertex_count();
                assert!(s.idx.iter().all(|&i| i < n));
                // every face stands as its normals say
                let (mut bad, mut area_bad, mut area) = (0, 0.0f64, 0.0f64);
                for t in s.idx.chunks_exact(3) {
                    let p = |k: usize| { let i = t[k] as usize * 3; [s.pos[i] as f64, s.pos[i + 1] as f64, s.pos[i + 2] as f64] };
                    let g = cross3(sub3(p(1), p(0)), sub3(p(2), p(0)));
                    let l = dot3(g, g).sqrt();
                    let m: [f64; 3] = std::array::from_fn(|a| (0..3).map(|k| s.nrm[t[k] as usize * 3 + a] as f64).sum::<f64>());
                    area += l * 0.5;
                    if dot3(g, m) < 0.0 {
                        bad += 1;
                        area_bad += l * 0.5;
                    }
                }
                println!("{name:14} style {style} pitch {pitch}: {how:?} {} triangles, {} vertices, {bad} turned ({area_bad:.3} of {area:.1} m2)", s.idx.len() / 3, n);
                assert!(area_bad < area * 4e-4, "{name} {style}: {area_bad} m2 face the wrong way");
                assert!(s.idx.len() / 3 < 42000, "{name}: {} triangles", s.idx.len() / 3);
                // the shell never shows through: the straw's top over every place of the shell's roof
                let mut shell = Roofer::new();
                shell.add(&b);
                let m = &shell.mesh;
                let roof = |i: usize| m.sty[i * 4] == 6;
                let top = |i: usize| s.pbr[i * 4 + 1] == P_SLOPE;
                let mut worst = (f32::INFINITY, 0.0, 0.0);
                let mut seen = 0;
                for t in m.idx.chunks_exact(3) {
                    if !roof(t[0] as usize) {
                        continue;
                    }
                    let p = |k: usize| { let i = t[k] as usize * 3; [m.pos[i], m.pos[i + 1], m.pos[i + 2]] };
                    let (a, c, d) = (p(0), p(1), p(2));
                    for i in 1..12 {
                        for j in 1..12 - i {
                            let (u, v) = (i as f32 / 12.0, j as f32 / 12.0);
                            let w = 1.0 - u - v;
                            let q: [f32; 3] = std::array::from_fn(|k| a[k] * u + c[k] * v + d[k] * w);
                            seen += 1;
                            let y = over(&s.pos, &s.idx, &top, q[0] - 1200.0, q[2] - 800.0);
                            let gap = y.map_or(-9.0, |y| y - q[1]);
                            if gap < worst.0 {
                                worst = (gap, q[0], q[2]);
                            }
                        }
                    }
                }
                println!("      least straw over the shell {:.3} m at {:.2},{:.2} of {seen}", worst.0, worst.1, worst.2);
                assert!(worst.0 > -0.002, "{name} {style}: the shell stands {} m through the straw at {},{}", -worst.0, worst.1, worst.2);
            }
        }
    }
}
