//! A pitched roof's parts (Quality.roofParts; Kobina, 10 Dec 2026: "joint caps, rain gutters and drain pipes"; research
//! in docs/research/houses): ridge and hip caps (a bent sheet, or half-round ridge tiles on clay and stone-coated roofs),
//! valley flashing, the fascia board under every eave, barge boards up the gables, gutters hung on the fascia
//! (half-round PVC or a galvanised box) and downpipes from them down a corner of the house, all from the roof
//! kernel's own skeleton: its arcs are the ridges, hips, valleys and rakes, its eave rings the eaves.
//!
//! Built by a second pass of the same shells (`Roofer::parts_mode`) for the chunks near the camera only (a layer of its
//! own, src/stream/layers.ts roofPartsLayer), so the city's shells stay as they were and a part costs nothing beyond
//! its range. Each part is surface class CLS_TRIM with aWall [roof kind, age, part, finish]: the building shader's trim
//! block (src/render/materials.ts TRIM_BODY) shades it, and rounds the round ones (`v` counts their facets).

use super::{dot, norm, sub, Bld, Roofer, Want};
use crate::skeleton::{point_in_ring, OUTSIDE, PLATEAU};

pub const CLS_TRIM: u8 = 11;

/// aWall[2]: what a part is (materials.ts TRIM_BODY reads the same numbers)
pub const PART_FASCIA: u8 = 1;
pub const PART_GUTTER: u8 = 2;
pub const PART_GUTTER_IN: u8 = 3;
pub const PART_PIPE: u8 = 4;
pub const PART_CAP: u8 = 5;
pub const PART_RIDGE_TILE: u8 = 6;
pub const PART_FLASHING: u8 = 7;
/// a parapet's coping (cast concrete or render, painted with the walls)
pub const PART_COPING: u8 = 8;
/// aWall[3]: the finish (0 paint or PVC, 1 galvanised steel)
const FIN_PAINT: u8 = 0;
const FIN_GALV: u8 = 1;

/// `Bld::parts` bits (src/gen/typology.ts planRoofParts writes them): fascia and barge boards; gutters; the gutters'
/// colour (2 bits: white, black, grey PVC, galvanised); their profile (half-round, box); downpipes (3 bits, 0 to 7)
pub const PF_FASCIA: u32 = 1;
pub const PF_GUTTER: u32 = 2;
const PF_GCOL_SHIFT: u32 = 2;
pub const PF_BOX: u32 = 16;
const PF_PIPES_SHIFT: u32 = 5;
/// a parapet's coping (flat and secret roofs; their outlets take the downpipes' and the gutters' colour bits)
pub const PF_COPING: u32 = 256;

/// the gutters' and downpipes' colours (linear bytes, as typology.ts's palettes): white, black and grey PVC, galvanised
const GUTTER_RGB: [[u8; 3]; 4] = [[196, 196, 190], [9, 9, 10], [92, 94, 94], [120, 124, 126]];
/// valley flashing: galvanised sheet
const FLASH_RGB: [u8; 3] = [112, 116, 118];

// dimensions (m): a 225 x 25 mm timber fascia set 40 mm back under the sheet's edge, a 112 mm half-round gutter on it
// (its centre 25 mm out from the eave line, so the sheet's edge drips into it), 75 mm downpipes
const FASCIA_IN: f64 = -0.065;
const FASCIA_OUT: f64 = -0.04;
const FASCIA_TOP: f64 = -0.005;
const FASCIA_BOT: f64 = -0.225;
const GUT_C: [f64; 2] = [0.025, -0.035];
const GUT_R: f64 = 0.06;
const GUT_T: f64 = 0.003;
const GUT_FACETS: usize = 5;
const PIPE_R: f64 = 0.0375;
const PIPE_FACETS: usize = 8;
const CAP_W: f64 = 0.19;
const TILE_R: f64 = 0.12;
const TILE_FACETS: usize = 6;
/// a coping: proud of each face of the parapet, its height over the parapet's top, its drip's depth below it
const COPE_OUT: f64 = 0.04;
const COPE_H: f64 = 0.06;
const COPE_DRIP: f64 = 0.03;

#[inline]
fn v3(p: [f64; 2], h: f64) -> [f64; 3] {
    [p[0], h, -p[1]]
}
#[inline]
fn add3(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
#[inline]
fn sub3(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
#[inline]
fn mul3(a: [f64; 3], s: f64) -> [f64; 3] {
    [a[0] * s, a[1] * s, a[2] * s]
}
#[inline]
fn dot3(a: [f64; 3], b: [f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
#[inline]
fn cross3(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
#[inline]
fn unit3(a: [f64; 3]) -> [f64; 3] {
    let l = dot3(a, a).sqrt().max(1e-12);
    mul3(a, 1.0 / l)
}

/// The outward miter at a ring's vertex between edges `i` (into it) and `k` (out of it), each moved out by its own
/// distance (the same construction as roof.rs offset_ring, outward and unclamped up to three times the offset)
fn miter(ring: &[[f64; 2]], k: usize, oi: f64, ok: f64) -> [f64; 2] {
    let n = ring.len();
    let i = (k + n - 1) % n;
    let di = norm(sub(ring[k], ring[i]));
    let dk = norm(sub(ring[(k + 1) % n], ring[k]));
    // outward normals (the ring's left is inside)
    let (ni, nk) = ([di[1], -di[0]], [dk[1], -dk[0]]);
    let det = ni[0] * nk[1] - ni[1] * nk[0];
    let mut m = if det.abs() < 1e-3 {
        let a = 0.5 * (oi + ok);
        [ni[0] * a, ni[1] * a]
    } else {
        [(oi * nk[1] - ok * ni[1]) / det, (ni[0] * ok - nk[0] * oi) / det]
    };
    let limit = 3.0 * oi.abs().max(ok.abs());
    let ml = dot(m, m).sqrt();
    if ml > limit && ml > 0.0 {
        m = [m[0] / ml * limit, m[1] / ml * limit];
    }
    m
}

/// One stretch of profile swept along a path: `offs[i][j]` is profile point j at path point i (relative to it), `vs[j]`
/// its v. Each quad faces away from the path point plus `core[i]` (or toward it with `inward`). Ends closed with the
/// profile's polygon where asked (it must then be a closed outline). Vertices are shared along the profile (the
/// material is flat-shaded: each triangle takes its own normal).
pub(super) struct Sweep<'a> {
    pub path: &'a [[f64; 3]],
    pub offs: &'a [Vec<[f64; 3]>],
    pub core: &'a [[f64; 3]],
    pub vs: &'a [f64],
    pub inward: bool,
    pub closed: bool,
    pub caps: [bool; 2],
    pub rgb: [u8; 3],
    pub wall: [u8; 4],
}

impl Roofer {
    pub(super) fn sweep(&mut self, b: &Bld, s: &Sweep) {
        let np = s.path.len();
        let nj = s.offs.first().map_or(0, |o| o.len());
        if np < 2 || nj < 2 {
            return;
        }
        let sty = [CLS_TRIM, b.typ, b.floors, b.seed];
        let base = self.mesh.vertex_count();
        let mut u = 0.0;
        for i in 0..np {
            if i > 0 {
                let d = sub3(s.path[i], s.path[i - 1]);
                u += dot3(d, d).sqrt();
            }
            for j in 0..nj {
                self.mesh.vert_w(add3(s.path[i], s.offs[i][j]), [u + b.u_off, s.vs[j]], s.rgb, sty, s.wall);
            }
        }
        let segs = if s.closed { np } else { np - 1 };
        for i in 0..segs {
            let i2 = (i + 1) % np;
            let c = mul3(add3(add3(s.path[i], s.core[i]), add3(s.path[i2], s.core[i2])), 0.5);
            for j in 0..nj - 1 {
                let (a, bb) = (base + (i * nj + j) as u32, base + (i * nj + j + 1) as u32);
                let (cc, d) = (base + (i2 * nj + j + 1) as u32, base + (i2 * nj + j) as u32);
                let pa = add3(s.path[i], s.offs[i][j]);
                let pb = add3(s.path[i], s.offs[i][j + 1]);
                let pc = add3(s.path[i2], s.offs[i2][j + 1]);
                let pd = add3(s.path[i2], s.offs[i2][j]);
                let n = cross3(sub3(pb, pa), sub3(pd, pa));
                let n2 = cross3(sub3(pd, pc), sub3(pb, pc));
                let nn = add3(n, n2);
                let mid = mul3(add3(add3(pa, pb), add3(pc, pd)), 0.25);
                let mut out = dot3(nn, sub3(mid, c)) >= 0.0;
                if s.inward {
                    out = !out;
                }
                if out {
                    self.mesh.idx.extend_from_slice(&[a, bb, cc, a, cc, d]);
                } else {
                    self.mesh.idx.extend_from_slice(&[a, cc, bb, a, d, cc]);
                }
            }
        }
        // the ends: the profile's outline, facing out of the path
        for (e, &on) in s.caps.iter().enumerate() {
            if !on || s.closed {
                continue;
            }
            let (i, i_in) = if e == 0 { (0, 1) } else { (np - 1, np - 2) };
            let t = unit3(sub3(s.path[i], s.path[i_in]));
            // two axes across the path for the outline's plane
            let a0 = if t[1].abs() < 0.9 { [0.0, 1.0, 0.0] } else { [1.0, 0.0, 0.0] };
            let ax = unit3(cross3(a0, t));
            let ay = cross3(t, ax);
            let mut pts = Vec::with_capacity(nj);
            let mut plane = Vec::with_capacity(nj);
            let mut uvs = Vec::with_capacity(nj);
            for j in 0..nj {
                let o = s.offs[i][j];
                pts.push(add3(s.path[i], o));
                plane.push([dot3(o, ax), dot3(o, ay)]);
                uvs.push([dot3(o, ax), dot3(o, ay) + 50.0]);
            }
            let keep = self.cur_wall;
            // (an end is flat: v past the round parts' facets marks it so, materials.ts TRIM_BODY)
            self.cur_wall = [s.wall[0], s.wall[1], if s.wall[2] == PART_GUTTER_IN { PART_GUTTER } else { s.wall[2] }, s.wall[3]];
            self.emit(&pts, &uvs, &plane, &[], s.rgb, sty, Want::Dir(t));
            self.cur_wall = keep;
        }
    }

    /// The parts of a straight-skeleton roof: `rings` and `eaves` in the skeleton's frame (relative to `c`), `weights`
    /// the edges' speeds (0 a gable end). Run after the skeleton is computed, in place of its faces.
    pub(super) fn parts_skeleton(&mut self, b: &Bld, rings: &[Vec<[f64; 2]>], eaves: &[Vec<[f64; 2]>], weights: &[f64], c: [f64; 2]) {
        let fl = b.parts;
        let kind = b.roof_kind & 15;
        let age = ((b.roof_kind >> 4) as u32 * 17).min(255) as u8;
        let world = |p: [f64; 2]| [p[0] + c[0], p[1] + c[1]];
        // --- the eaves: fascia and gutters, run by run (a gable end breaks a ring into runs)
        let mut wi = 0usize;
        for (ri, er) in eaves.iter().enumerate() {
            let n = er.len();
            let w = &weights[wi..wi + n];
            wi += n;
            if n < 3 || rings[ri].len() != n {
                continue;
            }
            let wr: Vec<[f64; 2]> = er.iter().map(|p| world(*p)).collect();
            // (no fascia or gutter along a wall shared with a neighbour: that eave runs into the neighbour's house)
            let w: Vec<f64> = (0..n).map(|k| if ri == 0 && k < 16 && (b.party >> k) & 1 == 1 { 0.0 } else { w[k] }).collect();
            for run in eave_runs(&w) {
                self.eave_run(b, &wr, &run.0, run.1, b.y_eave, None, fl, kind, age);
            }
        }
        // --- the arcs: ridges, hips and valleys get caps or flashing; rakes a barge board; a capped hip's rim a cap
        let mut faces: Vec<Vec<[f64; 2]>> = Vec::with_capacity(self.sk.edges.len());
        let mut face = std::mem::take(&mut self.face);
        for e in 0..self.sk.edges.len() as u32 {
            let mut poly = Vec::new();
            if self.sk.face(e, &mut face) && face.len() >= 3 {
                poly.extend(face.iter().map(|&ni| self.sk.nodes[ni as usize].p));
            }
            faces.push(poly);
        }
        self.face = face;
        let tile = kind == 5 || kind == 6;
        let narcs = self.sk.arcs.len();
        for ai in 0..narcs {
            let a = self.sk.arcs[ai];
            if a.fa == OUTSIDE || a.fb == OUTSIDE {
                continue;
            }
            let (na, nb) = (self.sk.nodes[a.a as usize], self.sk.nodes[a.b as usize]);
            let d2 = sub(nb.p, na.p);
            let len2 = dot(d2, d2).sqrt();
            if len2 < 0.15 && (nb.t - na.t).abs() * b.pitch < 0.15 {
                continue;
            }
            let pa = v3(world(na.p), b.y_eave + na.t * b.pitch);
            let pb = v3(world(nb.p), b.y_eave + nb.t * b.pitch);
            let mid = [(na.p[0] + nb.p[0]) * 0.5, (na.p[1] + nb.p[1]) * 0.5];
            let dir = norm(d2);
            let perp = [-dir[1], dir[0]];
            // each side: the flange's direction down (or up) the face, and the face's normal
            let side = |f: u32| -> Option<([f64; 3], [f64; 3], f64)> {
                if f == PLATEAU || f as usize >= faces.len() {
                    return None;
                }
                let ed = self.sk.edges[f as usize];
                if ed.w <= 0.0 {
                    // a gable's wall (upright, so no area in plan): straight down it, its outward normal
                    return Some(([0.0, -1.0, 0.0], [-ed.n[0], 0.0, ed.n[1]], 0.0));
                }
                let poly = &faces[f as usize];
                if poly.len() < 3 {
                    return None;
                }
                let g = if point_in_ring([mid[0] + perp[0] * 0.05, mid[1] + perp[1] * 0.05], poly) {
                    perp
                } else if point_in_ring([mid[0] - perp[0] * 0.05, mid[1] - perp[1] * 0.05], poly) {
                    [-perp[0], -perp[1]]
                } else {
                    return None;
                };
                let k = b.pitch / ed.w;
                let dh = k * dot(g, ed.n);
                let f3 = unit3([g[0], dh, -g[1]]);
                let n3 = unit3([-k * ed.n[0], 1.0, k * ed.n[1]]);
                Some((f3, n3, dh))
            };
            let (sa, sb) = (side(a.fa), side(a.fb));
            let gable = |f: u32| f != PLATEAU && (f as usize) < self.sk.edges.len() && self.sk.edges[f as usize].w <= 0.0;
            if gable(a.fa) || gable(a.fb) {
                // a rake: the barge board on the gable's face, under the sheet's edge
                if fl & PF_FASCIA == 0 {
                    continue;
                }
                let (gs, rs) = if gable(a.fa) { (sa, sb) } else { (sb, sa) };
                let (Some(gs), Some(_)) = (gs, rs) else { continue };
                // the gable's outward horizontal
                let out = unit3([gs.1[0], 0.0, gs.1[2]]);
                let prof = [[0.0, FASCIA_BOT], [0.028, FASCIA_BOT], [0.028, 0.03], [0.0, 0.03]];
                let offs: Vec<[f64; 3]> = prof.iter().map(|p| add3(mul3(out, p[0]), [0.0, p[1], 0.0])).collect();
                let core = add3(mul3(out, 0.014), [0.0, -0.1, 0.0]);
                let path = [pa, pb];
                self.sweep(b, &Sweep {
                    path: &path, offs: &[offs.clone(), offs], core: &[core, core], vs: &[0.0, 0.028, 0.283, 0.311],
                    inward: false, closed: false, caps: [true, true], rgb: [b.wall_rgb[0], b.wall_rgb[1], b.wall_rgb[2]],
                    wall: [kind, age, PART_FASCIA, FIN_PAINT],
                });
                continue;
            }
            // ridge, hip, valley, or a capped hip's rim (one face and the flat top)
            let (fa, fb) = match (sa, sb) {
                (Some(x), Some(y)) => (x, y),
                (Some(x), None) | (None, Some(x)) if a.fa == PLATEAU || a.fb == PLATEAU => {
                    // the flat top's side: level, away from the slope
                    let h = unit3([-x.0[0], 0.0, -x.0[2]]);
                    (x, (h, [0.0, 1.0, 0.0], 0.0))
                }
                _ => continue,
            };
            let valley = fa.2 > 1e-6 && fb.2 > 1e-6;
            let ridge = fa.2 < 1e-6 && fb.2 < 1e-6;
            if !valley && !ridge {
                continue;
            }
            let up = unit3(add3(fa.1, fb.1));
            // an eave's end of a hip or valley: the flanges narrowed there, so they stay on the roof
            let foot_a = na.t < 1e-6;
            let foot_b = nb.t < 1e-6;
            let along = unit3(sub3(pb, pa));
            let l3 = dot3(sub3(pb, pa), sub3(pb, pa)).sqrt();
            let taper = 0.3f64.min(l3 * 0.45);
            let mut path = vec![pa];
            let mut wscale = vec![if foot_a { 0.2 } else { 1.0 }];
            if foot_a {
                path.push(add3(pa, mul3(along, taper)));
                wscale.push(1.0);
            }
            if foot_b {
                path.push(sub3(pb, mul3(along, taper)));
                wscale.push(1.0);
            }
            path.push(pb);
            wscale.push(if foot_b { 0.2 } else { 1.0 });
            if valley {
                // a valley: a strip of flat galvanised sheet lying in it, 5 mm proud of each face
                let mk = |s: f64| vec![add3(mul3(fb.0, 0.22 * s), mul3(fb.1, 0.005)), mul3(up, 0.003), add3(mul3(fa.0, 0.22 * s), mul3(fa.1, 0.005))];
                let offs: Vec<Vec<[f64; 3]>> = wscale.iter().map(|&s| mk(s)).collect();
                let core: Vec<[f64; 3]> = path.iter().map(|_| mul3(up, -0.2)).collect();
                self.sweep(b, &Sweep {
                    path: &path, offs: &offs, core: &core, vs: &[0.0, 0.22, 0.44], inward: false, closed: false, caps: [false, false],
                    rgb: FLASH_RGB, wall: [kind, age, PART_FLASHING, FIN_GALV],
                });
                continue;
            }
            if tile {
                // half-round ridge tiles bedded on the ridge: a semicircle across it, its foot on each face
                let ax = unit3(sub3(fb.0, fa.0));
                let ay = up;
                let mk = |s: f64| -> Vec<[f64; 3]> {
                    let r = TILE_R * (0.55 + 0.45 * s);
                    (0..=TILE_FACETS)
                        .map(|j| {
                            let th = std::f64::consts::PI * (1.0 - j as f64 / TILE_FACETS as f64);
                            add3(mul3(ax, r * th.cos()), mul3(ay, r * th.sin() * 0.8 - 0.02))
                        })
                        .collect()
                };
                let offs: Vec<Vec<[f64; 3]>> = wscale.iter().map(|&s| mk(s)).collect();
                let core: Vec<[f64; 3]> = path.iter().map(|_| mul3(ay, -0.03)).collect();
                let vs: Vec<f64> = (0..=TILE_FACETS).map(|j| j as f64).collect();
                self.sweep(b, &Sweep {
                    path: &path, offs: &offs, core: &core, vs: &vs, inward: false, closed: false, caps: [!foot_a, !foot_b],
                    rgb: b.roof_rgb, wall: [kind, age, PART_RIDGE_TILE, FIN_PAINT],
                });
            } else {
                // a bent sheet cap: a flange down each face, a raised crown over the ridge
                let mk = |s: f64| {
                    let wv = CAP_W * s;
                    vec![
                        add3(mul3(fa.0, wv), mul3(fa.1, 0.012)),
                        add3(mul3(fa.0, 0.06 * s.max(0.5)), mul3(up, 0.035)),
                        mul3(up, 0.05),
                        add3(mul3(fb.0, 0.06 * s.max(0.5)), mul3(up, 0.035)),
                        add3(mul3(fb.0, wv), mul3(fb.1, 0.012)),
                    ]
                };
                let offs: Vec<Vec<[f64; 3]>> = wscale.iter().map(|&s| mk(s)).collect();
                let core: Vec<[f64; 3]> = path.iter().map(|_| mul3(up, -0.15)).collect();
                self.sweep(b, &Sweep {
                    path: &path, offs: &offs, core: &core, vs: &[0.0, 0.14, 0.2, 0.26, 0.4], inward: false, closed: false,
                    caps: [false, false], rgb: b.roof_rgb, wall: [kind, age, PART_CAP, if kind == 1 || kind == 2 { FIN_GALV } else { FIN_PAINT }],
                });
            }
        }
        // --- downpipes from the gutters at a few corners of the house
        let pipes = (fl >> PF_PIPES_SHIFT) & 7;
        if fl & PF_GUTTER != 0 && pipes > 0 && eaves[0].len() == rings[0].len() {
            let n = rings[0].len();
            let w = &weights[..n];
            let wr: Vec<[f64; 2]> = rings[0].iter().map(|p| world(*p)).collect();
            let er: Vec<[f64; 2]> = eaves[0].iter().map(|p| world(*p)).collect();
            let mut cand: Vec<usize> = Vec::new();
            for k in 0..n {
                let i = (k + n - 1) % n;
                let party = |e: usize| e < 16 && b.party & (1 << e) != 0;
                if w[i] <= 0.0 || w[k] <= 0.0 || party(i) || party(k) {
                    continue;
                }
                let (e0, e1) = (sub(wr[k], wr[i]), sub(wr[(k + 1) % n], wr[k]));
                if e0[0] * e1[1] - e0[1] * e1[0] <= 0.0 || dot(e0, e0) < 1.0 || dot(e1, e1) < 1.0 {
                    continue;
                }
                cand.push(k);
            }
            let picks = spread(&cand, &wr, pipes as usize, b.seed);
            for k in picks {
                let gm = miter(&er, k, 1.0, 1.0);
                let g = [er[k][0] + gm[0] * GUT_C[0], er[k][1] + gm[1] * GUT_C[0]];
                let fm = miter(&wr, k, 1.0, 1.0);
                let fml = dot(fm, fm).sqrt().max(1e-6);
                let off = 0.05 + PIPE_R;
                let wpt = [wr[k][0] + fm[0] / fml * off * 1.2, wr[k][1] + fm[1] / fml * off * 1.2];
                let run = dot(sub(g, wpt), sub(g, wpt)).sqrt();
                let y0 = b.y_eave + GUT_C[1] - GUT_R * 0.6;
                let y1 = y0 - 0.12;
                let y2 = y1 - run.max(0.05);
                let yg = b.y_ground;
                if y2 - yg < 0.6 {
                    continue;
                }
                let shoe = [wpt[0] + fm[0] / fml * 0.16, wpt[1] + fm[1] / fml * 0.16];
                let path = [v3(g, y0), v3(g, y1), v3(wpt, y2), v3(wpt, yg + 0.3), v3(shoe, yg + 0.1)];
                self.pipe(b, &path, GUTTER_RGB[((fl >> PF_GCOL_SHIFT) & 3) as usize], kind, age);
            }
        }
    }

    /// One run of eave (consecutive eave edges of a ring, `closed` when the whole ring is eave): its fascia and its
    /// gutter. `idx`: the ring's vertices along the run; `ys` heights per vertex (None: all at `y`).
    #[allow(clippy::too_many_arguments)]
    pub(super) fn eave_run(&mut self, b: &Bld, ring: &[[f64; 2]], idx: &[usize], closed: bool, y: f64, ys: Option<&[f64]>, fl: u32, kind: u8, age: u8) {
        let n = ring.len();
        let m = idx.len();
        if m < 2 {
            return;
        }
        // per point: the outward miter for unit offsets (square at an open run's ends)
        let mut path = Vec::with_capacity(m);
        let mut out = Vec::with_capacity(m);
        for (q, &k) in idx.iter().enumerate() {
            let mut v = miter(ring, k, 1.0, 1.0);
            if !closed && (q == 0 || q == m - 1) {
                let (a, bb) = if q == 0 { (ring[k], ring[(k + 1) % n]) } else { (ring[(k + n - 1) % n], ring[k]) };
                let d = norm(sub(bb, a));
                v = [d[1], -d[0]];
            }
            out.push([v[0], 0.0, -v[1]]);
            path.push(v3(ring[k], ys.map_or(y, |h| h[k])));
        }
        let up = [0.0, 1.0, 0.0];
        let at = |o: [f64; 3], p: [f64; 2]| add3(mul3(o, p[0]), mul3(up, p[1]));
        let caps = [!closed, !closed];
        if fl & PF_FASCIA != 0 {
            let prof = [[FASCIA_IN, FASCIA_TOP], [FASCIA_IN, FASCIA_BOT], [FASCIA_OUT, FASCIA_BOT], [FASCIA_OUT, FASCIA_TOP]];
            let offs: Vec<Vec<[f64; 3]>> = out.iter().map(|&o| prof.iter().map(|&p| at(o, p)).collect()).collect();
            let core: Vec<[f64; 3]> = out.iter().map(|&o| at(o, [(FASCIA_IN + FASCIA_OUT) * 0.5, (FASCIA_TOP + FASCIA_BOT) * 0.5])).collect();
            self.sweep(b, &Sweep {
                path: &path, offs: &offs, core: &core, vs: &[0.0, 0.22, 0.245, 0.465], inward: false, closed, caps,
                rgb: b.wall_rgb, wall: [kind, age, PART_FASCIA, FIN_PAINT],
            });
        }
        if fl & PF_GUTTER != 0 {
            let gcol = ((b.parts >> PF_GCOL_SHIFT) & 3) as usize;
            let rgb = GUTTER_RGB[gcol];
            let fin = if gcol == 3 { FIN_GALV } else { FIN_PAINT };
            let boxy = b.parts & PF_BOX != 0;
            // outer and inner skins (the inner one seen from above), the rims between them, the ends
            let (outer, inner): (Vec<[f64; 2]>, Vec<[f64; 2]>) = if boxy {
                let o = vec![[FASCIA_OUT, -0.02], [FASCIA_OUT, -0.125], [0.075, -0.125], [0.095, -0.02]];
                let i = vec![[0.092, -0.02], [0.072, -0.122], [FASCIA_OUT + GUT_T, -0.122], [FASCIA_OUT + GUT_T, -0.02]];
                (o, i)
            } else {
                let o = (0..=GUT_FACETS)
                    .map(|j| {
                        let th = std::f64::consts::PI * (1.0 + j as f64 / GUT_FACETS as f64);
                        [GUT_C[0] + GUT_R * th.cos(), GUT_C[1] + GUT_R * th.sin()]
                    })
                    .collect();
                let i = (0..=GUT_FACETS)
                    .map(|j| {
                        let th = std::f64::consts::PI * (2.0 - j as f64 / GUT_FACETS as f64);
                        [GUT_C[0] + (GUT_R - GUT_T) * th.cos(), GUT_C[1] + (GUT_R - GUT_T) * th.sin()]
                    })
                    .collect();
                (o, i)
            };
            let centre = if boxy { [0.03, -0.07] } else { GUT_C };
            let vs: Vec<f64> = (0..outer.len()).map(|j| j as f64).collect();
            let core: Vec<[f64; 3]> = out.iter().map(|&o| at(o, centre)).collect();
            let offs: Vec<Vec<[f64; 3]>> = out.iter().map(|&o| outer.iter().map(|&p| at(o, p)).collect()).collect();
            self.sweep(b, &Sweep { path: &path, offs: &offs, core: &core, vs: &vs, inward: false, closed, caps: [false, false], rgb, wall: [kind, age, if boxy { PART_FLASHING } else { PART_GUTTER }, fin] });
            let offs: Vec<Vec<[f64; 3]>> = out.iter().map(|&o| inner.iter().map(|&p| at(o, p)).collect()).collect();
            self.sweep(b, &Sweep { path: &path, offs: &offs, core: &core, vs: &vs, inward: true, closed, caps: [false, false], rgb, wall: [kind, age, if boxy { PART_FLASHING } else { PART_GUTTER_IN }, fin] });
            // the two rims (each a strip between the skins' tops) and, on an open run, the stop ends
            let lo = outer.len() - 1;
            for (a, bb) in [(outer[lo], inner[0]), (inner[inner.len() - 1], outer[0])] {
                let offs: Vec<Vec<[f64; 3]>> = out.iter().map(|&o| vec![at(o, a), at(o, bb)]).collect();
                let core: Vec<[f64; 3]> = out.iter().map(|&o| at(o, [(a[0] + bb[0]) * 0.5, a[1] - 0.05])).collect();
                self.sweep(b, &Sweep { path: &path, offs: &offs, core: &core, vs: &[40.0, 40.003], inward: false, closed, caps: [false, false], rgb, wall: [kind, age, PART_FLASHING, fin] });
            }
            if !closed {
                let ring2: Vec<[f64; 2]> = outer.iter().chain(inner.iter()).copied().collect();
                let ends: Vec<Vec<[f64; 3]>> = out.iter().map(|&o| ring2.iter().map(|&p| at(o, p)).collect()).collect();
                let vs2: Vec<f64> = (0..ring2.len()).map(|j| 40.0 + j as f64).collect();
                let core: Vec<[f64; 3]> = out.iter().map(|&o| at(o, centre)).collect();
                // (only the end polygons: a sweep of no length's sides would be nothing; a stop end is a flat plate)
                for e in 0..2 {
                    let (i, i_in) = if e == 0 { (0, 1) } else { (m - 1, m - 2) };
                    let p2 = [path[i], add3(path[i], mul3(unit3(sub3(path[i], path[i_in])), 0.002))];
                    let o2 = [ends[i].clone(), ends[i].clone()];
                    let c2 = [core[i], core[i]];
                    self.sweep(b, &Sweep { path: &p2, offs: &o2, core: &c2, vs: &vs2, inward: false, closed: false, caps: [false, true], rgb, wall: [kind, age, PART_FLASHING, fin] });
                }
            }
        }
    }

    /// A mono-pitch roof's parts: the fascia all round its edge (it has no overhang), the gutter along its low edge
    /// (`best`, where the rain runs off) and a downpipe at one end of it
    pub(super) fn parts_skillion(&mut self, b: &Bld, best: usize, top_of: &dyn Fn([f64; 2]) -> f64) {
        let ring = &b.rings[0];
        let n = ring.len();
        let kind = b.roof_kind & 15;
        let age = ((b.roof_kind >> 4) as u32 * 17).min(255) as u8;
        let ys: Vec<f64> = ring.iter().map(|p| top_of(*p)).collect();
        let ring = ring.clone();
        let all: Vec<usize> = (0..n).collect();
        self.eave_run(b, &ring, &all, true, b.y_eave, Some(&ys), b.parts & PF_FASCIA, kind, age);
        if b.parts & PF_GUTTER != 0 {
            let k2 = (best + 1) % n;
            self.eave_run(b, &ring, &[best, k2], false, b.y_eave, Some(&ys), b.parts & !PF_FASCIA, kind, age);
            if (b.parts >> PF_PIPES_SHIFT) & 7 > 0 {
                let k = if b.seed & 1 == 0 { best } else { k2 };
                let fm = miter(&ring, k, 1.0, 1.0);
                let fml = dot(fm, fm).sqrt().max(1e-6);
                let d = norm(sub(ring[k2], ring[best]));
                let inw = if k == best { 1.0 } else { -1.0 };
                // (no overhang: the gutter runs along the wall's top, the pipe straight down beside the corner)
                let g = [ring[k][0] + fm[0] / fml * 0.02 + d[0] * inw * 0.25, ring[k][1] + fm[1] / fml * 0.02 + d[1] * inw * 0.25];
                let o = [d[1], -d[0]];
                let gc = [g[0] + o[0] * GUT_C[0], g[1] + o[1] * GUT_C[0]];
                let wpt = [g[0] + o[0] * (0.05 + PIPE_R), g[1] + o[1] * (0.05 + PIPE_R)];
                let y0 = ys[k] + GUT_C[1] - GUT_R * 0.6;
                let yg = b.y_ground;
                if y0 - yg > 1.0 {
                    let shoe = [wpt[0] + o[0] * 0.16, wpt[1] + o[1] * 0.16];
                    let path = [v3(gc, y0), v3(wpt, y0 - 0.15), v3(wpt, yg + 0.3), v3(shoe, yg + 0.1)];
                    self.pipe(b, &path, GUTTER_RGB[((b.parts >> PF_GCOL_SHIFT) & 3) as usize], kind, age);
                }
            }
        }
    }

    /// A downpipe along a polyline (75 mm, octagonal, rounded by the shader), its foot closed
    /// A parapet's parts (flat and secret roofs, `top` = the deck plus `par`): its coping where PF_COPING (40 mm proud of
    /// both faces, a drip under each edge, painted with the walls, darkening with age), and its rainwater outlets
    /// (PF_PIPES, 0 to 7) through it just above the deck, near the corners of the longer free walls: a spout, a bend back
    /// to the wall and a downpipe to a shoe at its foot.
    pub(super) fn parts_parapet(&mut self, b: &Bld, par: f64) {
        let fl = b.parts;
        if par <= 0.0 {
            return;
        }
        let top = b.y_eave + par;
        let age = 50 + ((b.seed as u32).wrapping_mul(97) % 170) as u8;
        if fl & PF_COPING != 0 {
            let off = |m: [f64; 2], h: f64| [m[0], h, -m[1]];
            for ring in &b.rings {
                let n = ring.len();
                if n < 3 {
                    continue;
                }
                let mut path = Vec::with_capacity(n);
                let mut offs = Vec::with_capacity(n);
                let mut core = Vec::with_capacity(n);
                for k in 0..n {
                    let mo = miter(ring, k, COPE_OUT, COPE_OUT);
                    let mi = miter(ring, k, -(super::PARAPET_T + COPE_OUT), -(super::PARAPET_T + COPE_OUT));
                    path.push(v3(ring[k], top));
                    offs.push(vec![off(mo, -COPE_DRIP), off(mo, COPE_H), off(mi, COPE_H), off(mi, -COPE_DRIP), off(mo, -COPE_DRIP)]);
                    core.push(off([(mo[0] + mi[0]) * 0.5, (mo[1] + mi[1]) * 0.5], 0.5 * (COPE_H - COPE_DRIP)));
                }
                // (v: 0 to 0.09 the outer face, to 0.35 the top, to 0.44 the inner face, then the underside: materials.ts)
                self.sweep(b, &Sweep {
                    path: &path, offs: &offs, core: &core, vs: &[0.0, 0.09, 0.35, 0.44, 0.7], inward: false, closed: true, caps: [false, false],
                    rgb: b.wall_rgb, wall: [0, age, PART_COPING, FIN_PAINT],
                });
            }
        }
        let pipes = ((fl >> PF_PIPES_SHIFT) & 7) as usize;
        if pipes == 0 {
            return;
        }
        let ring = &b.rings[0];
        let n = ring.len();
        let party = |e: usize| e < 16 && b.party & (1 << e) != 0;
        let mut mids: Vec<[f64; 2]> = Vec::with_capacity(n);
        let mut cand: Vec<usize> = Vec::new();
        let mut front: Vec<usize> = Vec::new();
        for k in 0..n {
            let e = sub(ring[(k + 1) % n], ring[k]);
            mids.push([ring[k][0] + e[0] * 0.5, ring[k][1] + e[1] * 0.5]);
            if dot(e, e) >= 2.5 * 2.5 && !party(k) {
                if k == b.front as usize { front.push(k) } else { cand.push(k) }
            }
        }
        if cand.is_empty() {
            cand = front;
        }
        let yd = b.y_eave + 0.06;
        let yg = b.y_ground;
        if yd - yg < 1.2 {
            return;
        }
        let rgb = GUTTER_RGB[((fl >> PF_GCOL_SHIFT) & 3) as usize];
        for k in spread(&cand, &mids, pipes, b.seed) {
            let e = sub(ring[(k + 1) % n], ring[k]);
            let l = dot(e, e).sqrt();
            let d = [e[0] / l, e[1] / l];
            let out = [d[1], -d[0]];
            // (0.7 m from one end or the other, by the seed and the edge)
            let h = (b.seed as u32).wrapping_mul(31).wrapping_add(k as u32 * 17);
            let t = if h & 1 == 0 { 0.7 } else { l - 0.7 };
            let p = [ring[k][0] + d[0] * t, ring[k][1] + d[1] * t];
            let at = |s: f64| [p[0] + out[0] * s, p[1] + out[1] * s];
            let wall = 0.05 + PIPE_R;
            let path = [v3(at(-0.1), yd), v3(at(wall + 0.14), yd), v3(at(wall), yd - 0.18), v3(at(wall), yg + 0.3), v3(at(wall + 0.16), yg + 0.1)];
            self.pipe(b, &path, rgb, 0, 0);
        }
    }

    fn pipe(&mut self, b: &Bld, path: &[[f64; 3]], rgb: [u8; 3], kind: u8, age: u8) {
        let np = path.len();
        let mut offs: Vec<Vec<[f64; 3]>> = Vec::with_capacity(np);
        let mut xprev = [1.0, 0.0, 0.0];
        for i in 0..np {
            let tin = if i > 0 { unit3(sub3(path[i], path[i - 1])) } else { unit3(sub3(path[1], path[0])) };
            let tout = if i + 1 < np { unit3(sub3(path[i + 1], path[i])) } else { tin };
            let t = unit3(add3(tin, tout));
            // carried round the bends (parallel transport), the section widened in the bend's plane to keep the bore
            let mut x = sub3(xprev, mul3(t, dot3(xprev, t)));
            if dot3(x, x) < 1e-6 {
                x = if t[1].abs() < 0.9 { cross3([0.0, 1.0, 0.0], t) } else { cross3([1.0, 0.0, 0.0], t) };
            }
            x = unit3(x);
            xprev = x;
            let y = cross3(t, x);
            let half = (0.5 * (1.0 + dot3(tin, tout))).sqrt().max(0.5);
            let bend = unit3(sub3(tout, tin));
            let ring: Vec<[f64; 3]> = (0..=PIPE_FACETS)
                .map(|j| {
                    let th = std::f64::consts::TAU * j as f64 / PIPE_FACETS as f64;
                    let mut o = add3(mul3(x, PIPE_R * th.cos()), mul3(y, PIPE_R * th.sin()));
                    if half < 0.999 {
                        let k = dot3(o, bend);
                        o = add3(o, mul3(bend, k * (1.0 / half - 1.0)));
                    }
                    o
                })
                .collect();
            offs.push(ring);
        }
        let core = vec![[0.0; 3]; np];
        let vs: Vec<f64> = (0..=PIPE_FACETS).map(|j| j as f64).collect();
        self.sweep(b, &Sweep { path, offs: &offs, core: &core, vs: &vs, inward: false, closed: false, caps: [false, true], rgb, wall: [0, 0, PART_PIPE, 0] });
        let _ = (kind, age);
    }
}

/// Runs of consecutive eave edges (weight > 0) round a ring: each as the vertices along it and whether it closes
fn eave_runs(w: &[f64]) -> Vec<(Vec<usize>, bool)> {
    let n = w.len();
    if w.iter().all(|&x| x > 0.0) {
        return vec![((0..n).collect(), true)];
    }
    let mut out = Vec::new();
    let start = (0..n).find(|&k| w[k] <= 0.0).unwrap_or(0);
    let mut cur: Vec<usize> = Vec::new();
    for s in 1..=n {
        let k = (start + s) % n;
        if w[k] > 0.0 {
            if cur.is_empty() {
                cur.push(k);
            }
            cur.push((k + 1) % n);
        } else if !cur.is_empty() {
            out.push((std::mem::take(&mut cur), false));
        }
    }
    if !cur.is_empty() {
        out.push((cur, false));
    }
    out
}

/// Up to `count` of the candidate corners, spread round the house: the first by the seed, then each the farthest from
/// those already taken
fn spread(cand: &[usize], ring: &[[f64; 2]], count: usize, seed: u8) -> Vec<usize> {
    let mut out: Vec<usize> = Vec::new();
    if cand.is_empty() {
        return out;
    }
    out.push(cand[(seed as usize * 7 + 3) % cand.len()]);
    while out.len() < count.min(cand.len()) {
        let mut best = None;
        let mut bd = -1.0;
        for &k in cand {
            if out.contains(&k) {
                continue;
            }
            let d = out.iter().map(|&o| dot(sub(ring[k], ring[o]), sub(ring[k], ring[o]))).fold(f64::MAX, f64::min);
            if d > bd {
                bd = d;
                best = Some(k);
            }
        }
        match best {
            Some(k) => out.push(k),
            None => break,
        }
    }
    out
}
