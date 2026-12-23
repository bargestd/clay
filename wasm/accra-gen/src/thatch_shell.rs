//! A thatched house's shell (thatch.rs): the whole roof where the straw's own mesh is not drawn (beyond Quality.roofParts,
//! and on Low and Medium), and what stands under the straw where it is. The other kinds' shell is a sheet with a flat soffit;
//! this one is as thick as the straw at its eaves and up its gables, and stands inside the straw on every side, so the two
//! change places without the outline moving by more than a pixel and nothing of it shows under the straw.
//!
//! Its slopes carry the roof's kind and age to the shader as every kind's do (roof.rs roof_wall), and its cut edges the
//! straw's part code in the third byte (thatch.rs P_CUT); a slope's v is scaled so that its courses fall on the straw's,
//! and its u starts where the straw's does, so the shader deals both the same bundles.

use super::super::{dot, norm, sub, Bld, Mesh, Roofer, Want, CLS_GABLE, CLS_UNDERSIDE};
use super::*;

/// how far in from the straw's edge an eave's cut face stands (m), and how far under the slope's line a gable edge's goes
const IN: f64 = 0.105;
const RAKE: f64 = 0.19;
/// how far the slopes run past a gable's wall (the straw: VERGE)
const PAST: f64 = 0.15;
/// a mono-pitch roof's overhang (thatch.rs SHED_OUT, less what its cut faces stand in), and the depth of its edges
const SHED_IN: [f64; 3] = [SHED_OUT[0] - IN, SHED_OUT[1] - 0.07, SHED_OUT[2] - 0.02];
const SHED_DEEP: f64 = 0.14;
/// how far the straw bent over a mono-pitch roof's head stands over it
const SHED_TOP: f64 = 0.11;
/// a cut face's v at its top (m: the shader counts a slope's courses in it, src/render/materials.ts)
const CUT_V: f64 = 0.9 * COURSE;
/// the straw over a ridge: how far down the slopes it comes (it lies on them there), how far its crest stands over the
/// ridge (inside the straw's own: thatch.rs CAP_R, cap_at; no higher, or its two faces are so steep that the side away from
/// the sun is a dark strip while the slope under it is lit), and its v at both: from below a course's butts, for a ragged foot
const CAP_OUT: f64 = 0.5;
const CAP_TOP: f64 = 0.08;
const CAP_FOOT_V: f64 = (CAP_V - 0.16) * COURSE;
const CAP_TOP_V: f64 = (CAP_V + 0.47) * COURSE;
/// the straw seen from below on the shell, as dark as it is in its own shade (thatch.rs UNDER_RGB is the straw's colour:
/// Low and Medium have nothing that would shade it there)
const UNDER_SHELL: [u8; 3] = [0x2b, 0x1d, 0x13];
/// the sides of a tuft at a point
const TUFT_N: usize = 6;

/// The type of a building the plain shells draw no windows on (src/gen/typology.ts TYP.kiosk; src/gen/plainThatch.ts)
const BLIND: u8 = 7;

/// Low and Medium: a mesh of thatched houses' texture coordinates as the plain shells have theirs (src/gen/buildings.ts),
/// in place of the kernel's. A wall keeps its metres, its u past 10000 where it has no windows: the building has none, or
/// the wall runs on up over the eaves (a mono-pitch's sides and back, where the roof would cut a window; the eaves' height
/// in decimetres is the style's third byte here). Gables and undersides are (10000, -1), no window and no shade at the
/// foot; the roof says thatch in its v: -1001 - 128 x (its age, 0 to 15, and 16 more on its cut edges, 32 more on the
/// straw over its ridges) - the metres up it
/// (src/render/materials.ts, the plain shader's thatch).
pub fn plain_uvs(m: &mut Mesh) {
    let n = m.sty.len() / 4;
    let mut i = 0;
    while i < n {
        let (cls, typ, eave) = (m.sty[i * 4], m.sty[i * 4 + 1], m.sty[i * 4 + 2]);
        if cls < CLS_GABLE {
            // (a wall is four corners in turn: foot, top, foot, top; roof.rs wall_segments)
            let uv = &mut m.uv[i * 2..i * 2 + 8];
            if typ == BLIND || uv[3].max(uv[7]) > eave as f32 * 0.1 + 0.3 {
                uv.iter_mut().step_by(2).for_each(|u| *u += 10000.0);
            }
            i += 4;
            continue;
        }
        let (uv, wall) = (&mut m.uv[i * 2..i * 2 + 2], &m.wall[i * 4..i * 4 + 4]);
        if cls == CLS_GABLE || cls == CLS_UNDERSIDE {
            uv.copy_from_slice(&[10000.0, -1.0]);
        } else if wall[0] == KIND_THATCH {
            let k = wall[1] / 17 + match wall[2] { 0 => 0, P_CAP => 32, _ => 16 };
            uv[1] = -1001.0 - 128.0 * k as f32 - uv[1].clamp(0.0, 126.0);
        }
        i += 1;
    }
}

/// Keep the part of a polygon where `keep` is positive (a line's signed distance)
fn clip(poly: &[[f64; 2]], keep: &dyn Fn([f64; 2]) -> f64, out: &mut Vec<[f64; 2]>) {
    out.clear();
    for i in 0..poly.len() {
        let (a, b) = (poly[i], poly[(i + 1) % poly.len()]);
        let (ka, kb) = (keep(a), keep(b));
        if ka >= 0.0 {
            out.push(a);
        }
        if (ka > 0.0 && kb < 0.0) || (ka < 0.0 && kb > 0.0) {
            out.push(lerp2(a, b, ka / (ka - kb)));
        }
    }
}

impl Roofer {
    /// four corners of a face in turn, as `want` faces
    fn slab(&mut self, p: [[f64; 3]; 4], uv: [[f64; 2]; 4], rgb: [u8; 3], sty: [u8; 4], wall: [u8; 4], want: Want) {
        let e = sub3(p[1], p[0]);
        let f = sub3(p[3], p[0]);
        let (w, h) = (dot3(e, e).sqrt(), dot3(f, f).sqrt());
        self.cur_wall = wall;
        // (its own plane, for the triangulation: any four corners in turn)
        self.emit(&p, &uv, &[[0.0, 0.0], [w, 0.0], [w, h], [0.0, h]], &[], rgb, sty, want);
        self.cur_wall = [0; 4];
    }

    /// three corners of a face in turn, as `want` faces
    fn wedge(&mut self, p: [[f64; 3]; 3], uv: [[f64; 2]; 3], rgb: [u8; 3], sty: [u8; 4], wall: [u8; 4], want: Want) {
        self.cur_wall = wall;
        self.emit(&p, &uv, &[[0.0, 0.0], [1.0, 0.0], [0.0, 1.0]], &[], rgb, sty, want);
        self.cur_wall = [0; 4];
    }

    /// The shell of a straight-skeleton roof, after `self.sk` has been worked out (roof.rs roof_skeleton)
    pub(crate) fn thatch_shell(&mut self, b: &Bld, rings: &[Vec<[f64; 2]>], c: [f64; 2]) {
        let mut nodes = std::mem::take(&mut self.face);
        let mut roof = Roof::new(b, c, b.pitch, b.y_eave);
        let used = read_skeleton(&mut roof, &self.sk, b, rings, &mut nodes);
        let kind = super::super::roof_wall(b);
        let (cut, cap) = ([kind[0], kind[1], P_CUT, 0], [kind[0], kind[1], P_CAP, 0]);
        let (rsty, gsty, usty) = (Self::sty(b, b.roof_cls), Self::sty(b, CLS_GABLE), Self::sty(b, CLS_UNDERSIDE));
        let rgb = b.roof_rgb;
        let top = roof.faces.iter().fold(0.0f64, |m, f| m.max(f.tmax)) * roof.sk;
        let kv = if top > 0.0 { ((top / COURSE).round().max(2.0)) * COURSE / top * roof.sk } else { roof.sk };
        let eaves = roof.faces.iter().fold(0.0f64, |m, f| m.max(f.ov));
        // how far up the slopes the cut face at the eaves stands: inside the straw's rounded corners too
        let dt = if eaves > 0.3 {
            roof.corners.iter().filter(|c| c.turns > 0 && c.sig > 0.0 && c.ta < 1e-6).fold(IN, |m, c| m.max(c.rho0 * (1.0 - c.beta.cos()) + IN * c.beta.cos())).min(eaves * 0.6)
        } else {
            0.0
        };
        // (and how deep it is: over the straw's underside, which runs from its cut ends back to the wall)
        let deep = if dt > 0.0 { THICK - STEP - LIFT - 0.012 - (dt - 0.09) / (eaves - 0.09) * (THICK - STEP - LIFT + AT_WALL + LIFT) } else { 0.0 };
        let y = |t: f64| b.y_eave + b.pitch * t;
        let at3 = |p: [f64; 2], y: f64| [c[0] + p[0], y, -(c[1] + p[1])];
        let dir3 = |d: [f64; 2]| [d[0], 0.0, -d[1]];
        let down = Want::Dir([0.0, -1.0, 0.0]);
        let (mut poly, mut kept, mut pts, mut uvs) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
        let (mut lv, mut xs, mut traps) = (Vec::new(), Vec::new(), Vec::new());
        for fi in 0..roof.faces.len() {
            let f = &roof.faces[fi];
            // a side that ends on a gable runs past its wall
            let past = |s: &Seg| match s.end {
                End::Verge(v) => PAST / dot(f.d, roof.verges[v as usize].o).abs().max(0.4) * if s.b[1] > s.a[1] { 1.0 } else { -1.0 },
                _ => 0.0,
            };
            let place = |u: f64, t: f64| [f.p0[0] + f.d[0] * u + f.n[0] * t, f.p0[1] + f.d[1] * u + f.n[1] * t];
            // ---- the slope, from the cut face up
            // (each side by itself, level steps between them: only a gable's own side moves out)
            poly.clear();
            for s in &f.seg {
                let e = past(s);
                for q in [s.a, s.b] {
                    let q = [q[0] + e, q[1]];
                    if poly.last().map_or(true, |l: &[f64; 2]| dot(sub(q, *l), sub(q, *l)) > 1e-10) {
                        poly.push(q);
                    }
                }
            }
            while poly.len() > 1 && dot(sub(poly[0], poly[poly.len() - 1]), sub(poly[0], poly[poly.len() - 1])) <= 1e-10 {
                poly.pop();
            }
            clip(&poly, &|p| p[1] - dt, &mut kept);
            if kept.len() < 3 {
                continue;
            }
            pts.clear();
            uvs.clear();
            for p in &kept {
                pts.push(at3(place(p[0], p[1]), y(p[1])));
                uvs.push([f.u0 + p[0], p[1] * kv]);
            }
            self.cur_wall = kind;
            self.emit(&pts, &uvs, &kept, &[], rgb, rsty, Want::Up);
            self.cur_wall = [0; 4];
            // ---- the cut face at its eave, and the straw's underside back to the wall
            let out = [-f.n[0], -f.n[1]];
            if dt > 0.0 {
                roof.traps(f, dt, dt + 0.05, &mut lv, &mut xs, &mut traps);
                for t in traps.iter().filter(|t| t.a == dt) {
                    let (l, r) = (&f.seg[t.l], &f.seg[t.r]);
                    let (ul, ur) = (Roof::cross(l, dt) + past(l), Roof::cross(r, dt) + past(r));
                    let (p, q) = (place(ul, dt), place(ur, dt));
                    let (hi, lo) = (y(dt), b.y_eave - deep);
                    self.slab([at3(p, lo), at3(q, lo), at3(q, hi), at3(p, hi)], [[ul, 0.0], [ur, 0.0], [ur, CUT_V], [ul, CUT_V]], rgb, rsty, cut, Want::Dir(dir3(out)));
                    if f.ov > 0.12 {
                        let wall = |s: &Seg| match s.end {
                            End::Corner(k) if roof.corners[k as usize].ta < 1e-6 => { let c = &roof.corners[k as usize]; [c.a[0] + c.v[0] * f.ov, c.a[1] + c.v[1] * f.ov] }
                            _ => place(Roof::cross(s, f.ov) + past(s), f.ov),
                        };
                        let (wl, wr) = (wall(l), wall(r));
                        self.slab([at3(p, lo), at3(q, lo), at3(wr, b.y_eave), at3(wl, b.y_eave)], [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]], UNDER_SHELL, usty, [0; 4], down);
                    }
                }
            }
            // ---- the cut edge up a gable: under the eave down to the straw's underside there, then RAKE deep
            for s in &f.seg {
                let party = s.end == End::Free && (s.b[1] - s.a[1]).abs() > 1e-3;
                if !party && !matches!(s.end, End::Verge(_)) {
                    continue;
                }
                let right = s.b[1] > s.a[1];
                let (ta, tb) = if right { (s.a[1], s.b[1]) } else { (s.b[1], s.a[1]) };
                let e = past(s);
                let p = |t: f64, e: f64| place(Roof::cross(s, t) + e, t);
                let side = Want::Dir(dir3(if right { f.d } else { [-f.d[0], -f.d[1]] }));
                let under = |t: f64| b.y_eave - deep * (1.0 - (t - dt) / (f.ov - dt).max(1e-6)).clamp(0.0, 1.0);
                let (t0, t1) = (ta.max(dt), tb.min(f.ov));
                if f.ov > 0.12 && t1 > t0 + 1e-3 {
                    self.slab([at3(p(t0, e), under(t0)), at3(p(t1, e), under(t1)), at3(p(t1, e), y(t1)), at3(p(t0, e), y(t0))], [[t0, 0.0], [t1, 0.0], [t1, CUT_V], [t0, CUT_V]], rgb, rsty, cut, side);
                }
                let t0 = if f.ov > 0.12 { ta.max(f.ov) } else { ta };
                if !party && tb > t0 + 1e-3 {
                    self.slab([at3(p(t0, e), y(t0) - RAKE), at3(p(tb, e), y(tb) - RAKE), at3(p(tb, e), y(tb)), at3(p(t0, e), y(t0))], [[t0, 0.0], [tb, 0.0], [tb, CUT_V], [t0, CUT_V]], rgb, rsty, cut, side);
                    self.slab([at3(p(t0, e), y(t0) - RAKE), at3(p(tb, e), y(tb) - RAKE), at3(p(tb, 0.0), y(tb)), at3(p(t0, 0.0), y(t0))], [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]], UNDER_SHELL, usty, [0; 4], down);
                }
            }
        }
        // ---- the gables' own walls, no wider than the house
        let wall: Vec<([f64; 2], [f64; 2])> = rings.iter().flat_map(|r| (0..r.len()).map(|k| (r[k], r[(k + 1) % r.len()]))).collect();
        for e in 0..self.sk.edges.len() {
            let ed = self.sk.edges[e];
            if ed.w > 0.0 || !self.sk.face(e as u32, &mut nodes) || nodes.len() < 3 {
                continue;
            }
            poly.clear();
            poly.extend(nodes.iter().map(|&i| { let n = &self.sk.nodes[i as usize]; [dot(sub(n.p, ed.p0), ed.d), n.t] }));
            if let Some(w) = wall.get(e) {
                let (s0, s1) = (dot(sub(w.0, ed.p0), ed.d), dot(sub(w.1, ed.p0), ed.d));
                clip(&poly, &|p| p[0] - s0, &mut kept);
                clip(&kept, &|p| s1 - p[0], &mut poly);
            }
            if poly.len() < 3 {
                continue;
            }
            pts.clear();
            uvs.clear();
            for p in &poly {
                pts.push(at3([ed.p0[0] + ed.d[0] * p[0], ed.p0[1] + ed.d[1] * p[0]], y(p[1])));
                uvs.push([p[0], y(p[1]) - b.y_ground]);
            }
            let len = dot(sub(self.sk.nodes[ed.n1 as usize].p, ed.p0), sub(self.sk.nodes[ed.n1 as usize].p, ed.p0)).sqrt();
            self.cur_wall = [((len * 4.0).round().min(255.0)) as u8, 0, b.seed, 0];
            self.emit(&pts, &uvs, &poly, &[], b.wall_rgb, gsty, Want::Dir([-ed.n[0], 0.0, ed.n[1]]));
            self.cur_wall = [0; 4];
        }
        // ---- the straw over its ridges, and the tufts at its points
        let mut over: Vec<(Over, Vec<u32>)> = Vec::new();
        skeleton_caps(&roof, &self.sk, &used, &mut |o, planes| over.push((o, planes.to_vec())));
        for (o, planes) in &over {
            // (the lowest of the slopes round it: over a ridge or a point, the roof itself)
            let on = |p: [f64; 2]| y(planes.iter().map(|&f| { let f = &roof.faces[f as usize]; dot(sub(p, f.p0), f.n) }).fold(f64::INFINITY, f64::min));
            let foot = |m: [f64; 2], g: [f64; 2], r: f64| { let p = [m[0] + g[0] * r, m[1] + g[1] * r]; at3(p, on(p) - 0.006) };
            match *o {
                Over::Ridge { k, ends } => {
                    let (a, z, u0) = { let c = &roof.corners[k as usize]; (c.a, c.b, c.u0 + CAP_U) };
                    let (dir, l) = (norm(sub(z, a)), dot(sub(z, a), sub(z, a)).sqrt());
                    let ext = ends.map(|e| match e { CapEnd::Round => 0.0, CapEnd::On(x) => x, CapEnd::Cut(x, _) => (x - 0.02) * PAST / VERGE + 0.01 });
                    let (x0, x1) = (-ext[0], l + ext[1]);
                    let at = |x: f64| [a[0] + dir[0] * x, a[1] + dir[1] * x];
                    let crest = |m: [f64; 2]| at3(m, on(m) + CAP_TOP);
                    for side in [-1.0, 1.0] {
                        let g = [-dir[1] * side, dir[0] * side];
                        let (s0, s1) = (skew(&ends, dir, g, 0.0) * CAP_OUT, skew(&ends, dir, g, 1.0) * CAP_OUT);
                        self.slab([foot(at(x0 + s0), g, CAP_OUT), foot(at(x1 + s1), g, CAP_OUT), crest(at(x1)), crest(at(x0))],
                            [[u0 + x0, CAP_FOOT_V], [u0 + x1, CAP_FOOT_V], [u0 + x1, CAP_TOP_V], [u0 + x0, CAP_TOP_V]], rgb, rsty, cap, Want::Up);
                    }
                    for (q, end) in ends.into_iter().enumerate() {
                        let (o, m) = if q == 0 { ([-dir[0], -dir[1]], at(x0)) } else { (dir, at(x1)) };
                        match end {
                            CapEnd::Round => {
                                let g = |i: usize| { let (s, c) = ((i as f64 / 4.0 - 0.5) * std::f64::consts::PI).sin_cos(); [o[0] * c - o[1] * s, o[1] * c + o[0] * s] };
                                for i in 0..4 {
                                    let u = u0 + 31.0 + i as f64 * 0.3;
                                    self.wedge([foot(m, g(i), CAP_OUT), foot(m, g(i + 1), CAP_OUT), crest(m)], [[u, CAP_FOOT_V], [u + 0.3, CAP_FOOT_V], [u + 0.15, CAP_TOP_V]], rgb, rsty, cap, Want::Up);
                                }
                            }
                            CapEnd::Cut(_, sk) => {
                                for side in [-1.0, 1.0] {
                                    let g = [-o[1] * side, o[0] * side];
                                    let t = sk * side * CAP_OUT;
                                    self.wedge([foot([m[0] + o[0] * t, m[1] + o[1] * t], g, CAP_OUT), at3(m, on(m) - 0.006), crest(m)], [[u0, 0.1 * CUT_V], [u0 + CAP_OUT, 0.1 * CUT_V], [u0 + CAP_OUT, CUT_V]], rgb, rsty, cut, Want::Dir(dir3(o)));
                                }
                            }
                            CapEnd::On(_) => {}
                        }
                    }
                }
                Over::Tuft { at, t } => {
                    // (thatch.rs tuft, inside it: a skirt lying on the slopes, a neck where it is bound, a head)
                    let k = (t / 3.0).clamp(0.7, 1.15);
                    let top = y(t) + LIFT;
                    let ring = |i: usize, r: f64, h: f64| { let (s, c) = (i as f64 / TUFT_N as f64 * std::f64::consts::TAU).sin_cos(); at3([at[0] + c * r, at[1] + s * r], top + h) };
                    let g = |i: usize| { let (s, c) = (i as f64 / TUFT_N as f64 * std::f64::consts::TAU).sin_cos(); [c, s] };
                    let v = |x: f64| (CAP_V + 9.0 + x) * COURSE;
                    for i in 0..TUFT_N {
                        let (j, u) = (i + 1, i as f64 * 0.37);
                        let (n0, n1, h0, h1) = (ring(i, 0.06 * k, 0.18 * k), ring(j, 0.06 * k, 0.18 * k), ring(i, 0.115 * k, 0.36 * k), ring(j, 0.115 * k, 0.36 * k));
                        let m = g(i);
                        let m1 = g(j);
                        let side = Want::Dir(dir3([m[0] + m1[0], m[1] + m1[1]]));
                        self.slab([foot(at, m, 0.46 * k), foot(at, m1, 0.46 * k), n1, n0], [[u, v(-0.16)], [u + 0.37, v(-0.16)], [u + 0.25, v(0.47)], [u + 0.12, v(0.47)]], rgb, rsty, cap, Want::Up);
                        self.slab([n0, n1, h1, h0], [[u, v(1.0)], [u + 0.1, v(1.0)], [u + 0.1, v(1.4)], [u, v(1.4)]], rgb, rsty, cap, side);
                        self.wedge([h0, h1, ring(0, 0.0, 0.48 * k)], [[u, v(1.4)], [u + 0.1, v(1.4)], [u + 0.05, v(1.49)]], rgb, rsty, cap, Want::Up);
                    }
                }
            }
        }
        // ---- a capped hip's flat top
        let plateaus = std::mem::take(&mut self.sk.plateaus);
        for pl in &plateaus {
            pts.clear();
            uvs.clear();
            poly.clear();
            let mut holes: Vec<u32> = Vec::new();
            for (i, l) in std::iter::once(&pl.outer).chain(pl.holes.iter()).enumerate() {
                if i > 0 {
                    holes.push(poly.len() as u32);
                }
                for &n in l {
                    let p = self.sk.nodes[n as usize].p;
                    pts.push(at3(p, y(self.sk.t_cap)));
                    uvs.push([p[0], 300.0 * COURSE + p[1]]);
                    poly.push(p);
                }
            }
            self.cur_wall = kind;
            self.emit(&pts, &uvs, &poly, &holes, rgb, rsty, Want::Up);
            self.cur_wall = [0; 4];
        }
        self.sk.plateaus = plateaus;
        self.face = nodes;
    }

    /// The roof of a mono-pitch house's shell, its walls made (roof.rs skillion): out past its free sides as the straw is
    pub(crate) fn thatch_shed_shell(&mut self, b: &Bld, best: usize, rise: f64, depth: f64) {
        let ring = &b.rings[0];
        let n = ring.len();
        let c = ring[best];
        let (d, nrm) = shed_frame(ring, best);
        let pitch = rise / depth;
        let (straw, _) = shed_outline(b, best, SHED_OUT);
        let (outline, side) = shed_outline(b, best, SHED_IN);
        let x = |p: [f64; 2]| dot(sub(p, c), nrm);
        let (lo, hi) = straw.iter().fold((f64::INFINITY, f64::NEG_INFINITY), |m, p| (m.0.min(x(*p)), m.1.max(x(*p))));
        // (a footprint that runs on below its longest side lies flat there)
        let flat = if ring.iter().any(|p| x(*p) < -0.3) { 0.0 } else { f64::NEG_INFINITY };
        let y = |x: f64| b.y_eave + pitch * x.max(flat);
        let sk = (1.0 + pitch * pitch).sqrt();
        let top = (hi - lo) * sk;
        let kv = (top / COURSE).round().max(2.0) * COURSE / top * sk;
        let kind = super::super::roof_wall(b);
        let (cut, cap) = ([kind[0], kind[1], P_CUT, 0], [kind[0], kind[1], P_CAP, 0]);
        let (rsty, usty) = (Self::sty(b, b.roof_cls), Self::sty(b, CLS_UNDERSIDE));
        let at3 = |p: [f64; 2], y: f64| [p[0], y, -p[1]];
        let frame = |p: [f64; 2]| [dot(sub(p, c), d), x(p)];
        let face = |me: &mut Self, poly: &[[f64; 2]], holes: &[u32]| {
            if poly.len() < 3 {
                return;
            }
            let pts: Vec<[f64; 3]> = poly.iter().map(|q| at3([c[0] + d[0] * q[0] + nrm[0] * q[1], c[1] + d[1] * q[0] + nrm[1] * q[1]], y(q[1]))).collect();
            let uvs: Vec<[f64; 2]> = poly.iter().map(|q| [q[0], (q[1] - lo) * kv]).collect();
            me.cur_wall = kind;
            me.emit(&pts, &uvs, poly, holes, b.roof_rgb, rsty, Want::Up);
            me.cur_wall = [0; 4];
        };
        let mut poly: Vec<[f64; 2]> = outline.iter().map(|p| frame(*p)).collect();
        if flat == 0.0 && b.rings.len() == 1 {
            let (mut up, mut dn) = (Vec::new(), Vec::new());
            clip(&poly, &|p| p[1], &mut up);
            clip(&poly, &|p| -p[1], &mut dn);
            face(self, &up, &[]);
            face(self, &dn, &[]);
        } else {
            let mut holes = Vec::new();
            for h in &b.rings[1..] {
                holes.push(poly.len() as u32);
                poly.extend(h.iter().map(|p| frame(*p)));
            }
            face(self, &poly, &holes);
        }
        for k in 0..n {
            if side[k] == ShedEdge::Party {
                continue;
            }
            let (p, q, wp, wq) = (outline[k], outline[(k + 1) % n], ring[k], ring[(k + 1) % n]);
            let e = norm(sub(q, p));
            let len = dot(sub(q, p), sub(q, p)).sqrt();
            let (yp, yq) = (y(x(p)), y(x(q)));
            // (its head has the straw bent over it, as a ridge's)
            let up = if side[k] == ShedEdge::Head { SHED_TOP } else { 0.0 };
            self.slab([at3(p, yp - SHED_DEEP), at3(q, yq - SHED_DEEP), at3(q, yq + up), at3(p, yp + up)], [[0.0, 0.0], [len, 0.0], [len, CUT_V], [0.0, CUT_V]], b.roof_rgb, rsty, cut, Want::Dir([e[1], 0.0, e[0]]));
            if up > 0.0 {
                let u0 = 40.0 + 40.0 * k as f64;
                // (down the slope from each end, along the roof's own side where one runs down from it)
                let foot = |p: [f64; 2], next: [f64; 2]| {
                    let (a, l) = (norm(sub(next, p)), dot(sub(next, p), sub(next, p)).sqrt());
                    let c = -dot(a, nrm);
                    let f = if c > 0.5 { let r = (CAP_OUT / c).min(l); [p[0] + a[0] * r, p[1] + a[1] * r] } else { [p[0] - nrm[0] * CAP_OUT, p[1] - nrm[1] * CAP_OUT] };
                    at3(f, y(x(f)) - 0.006)
                };
                let (fp, fq) = (foot(p, outline[(k + n - 1) % n]), foot(q, outline[(k + 2) % n]));
                self.slab([fp, fq, at3(q, yq + up), at3(p, yp + up)], [[u0, CAP_FOOT_V], [u0 + len, CAP_FOOT_V], [u0 + len, CAP_TOP_V], [u0, CAP_TOP_V]], b.roof_rgb, rsty, cap, Want::Up);
                for (f, p, yp, s) in [(fp, p, yp, -1.0), (fq, q, yq, 1.0)] {
                    self.wedge([f, at3(p, yp - 0.006), at3(p, yp + up)], [[0.0, 0.1 * CUT_V], [CAP_OUT, 0.1 * CUT_V], [CAP_OUT, CUT_V]], b.roof_rgb, rsty, cut, Want::Dir([e[0] * s, 0.0, -e[1] * s]));
                }
            }
            let t = |p: [f64; 2]| b.y_eave + rise * (x(p) / depth).clamp(0.0, 1.0);
            self.slab([at3(p, yp - SHED_DEEP), at3(q, yq - SHED_DEEP), at3(wq, t(wq)), at3(wp, t(wp))], [[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]], UNDER_SHELL, usty, [0; 4], Want::Dir([0.0, -1.0, 0.0]));
        }
    }
}
