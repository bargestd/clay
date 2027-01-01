//! What makes the terminal ONE building (Kobina, 1 Jan 2027: "no way to go from arrival to departure, stairs and elevator missing ... no connection between parts"): arrivals under departures at
//! its true depth, the way up from the greeters to the check-in hall, the upper corridor people walk in off the aircraft by, the bridges to the aircraft, the lifts, the toilets. Every height is
//! from the check-in hall's floor. Openings are cut out of what the other files made (`carve`): a wall, a ceiling, a floor and what bars a walker, all at once. What of it is seen in the walks
//! through the real one and what is ours: docs/research/airport/reports/real-place.md, "Ways up and down".
use crate::gallery::*;
use crate::hall::*;
use crate::moves::length;
use crate::walk::Floor;
use accra_rooms::{doors::Leaf, finish::*, lift::{Lift, Mark, CAR, LANDING}, shape::*, Mesh, P};
use wasm_bindgen::prelude::*;

/// arrivals' floor and the apron; the corridor off the aircraft (as high as the outer building's links let it be: bridges.rs)
pub const DOWN: f32 = -7.5; pub const UPPER: f32 = -3.0;
/// the way up from arrivals: its box on the plan, where its flights begin, how far its upper landing reaches
pub const LINK: [f32; 4] = [37.4, 40.0, 54.9, 52.4]; const EDGE: f32 = 44.6;

/// a lift and what it is made of: its doors and cabin (`leaves`), the shaft's own walls
pub struct Bank { pub lift: Lift, pub leaves: Vec<Leaf>, pub solid: Mesh, told: bool }

// ------------------------------------------------------------------ cutting
/// `b`: x, y, z from and to (map). What of a mesh is in the box is taken out, its faces cut along the box's sides
fn cut(m: &mut Mesh, b: [f32; 6]) {
    let (lo, hi) = ([b[0], b[2], -b[4]], [b[3], b[5], -b[1]]); let old = std::mem::take(&mut m.idx); let mut keep = Vec::with_capacity(old.len());
    for t in old.chunks_exact(3) {
        let p = |i: u32| -> P { let i = i as usize * 3; [m.pos[i], m.pos[i + 1], m.pos[i + 2]] }; let v = [p(t[0]), p(t[1]), p(t[2])];
        if (0..3).any(|k| v.iter().all(|q| q[k] <= lo[k] + 1e-4) || v.iter().all(|q| q[k] >= hi[k] - 1e-4)) { keep.extend(t); continue; }
        let mut inn: Vec<P> = v.to_vec(); let mut out: Vec<Vec<P>> = vec![];
        for k in 0..3 { for (at, s) in [(lo[k], -1.0f32), (hi[k], 1.0)] {
            let (mut a, mut z) = (vec![], vec![]); for i in 0..inn.len() { let (p, q) = (inn[i], inn[(i + 1) % inn.len()]); let (d, e) = ((p[k] - at) * s, (q[k] - at) * s); if d >= 0.0 { a.push(p); } if d <= 0.0 { z.push(p); } if d * e < 0.0 { let t = d / (d - e); let c = [0, 1, 2].map(|j| p[j] + (q[j] - p[j]) * t); a.push(c); z.push(c); } }
            if a.len() > 2 { out.push(a); } inn = z; if inn.len() < 3 { break; } } if inn.len() < 3 { break; } }
        if inn.len() < 3 { keep.extend(t); continue; }
        let (n, c) = (t[0] as usize * 4, t[0] as usize * 4); let (n, c) = ([m.nrm[n], m.nrm[n + 1], m.nrm[n + 2], m.nrm[n + 3]], [m.col[c], m.col[c + 1], m.col[c + 2], m.col[c + 3]]);
        for q in out { let o = (m.pos.len() / 3) as u32; for p in &q { m.pos.extend(p); m.nrm.extend(n); m.col.extend(c); } for i in 1..q.len() as u32 - 1 { keep.extend([o, o + i, o + i + 1]); } }
    }
    m.idx = keep;
}
/// every face in a box seen from behind too: the same once more, turned over, a hair behind it (what is fixed to the front of a wall has its own back in the wall's plane)
pub(crate) fn backs(m: &mut Mesh, b: [f32; 6]) {
    let n = m.idx.len(); let at = |i: u32| { let i = i as usize * 3; [m.pos[i], m.pos[i + 1], m.pos[i + 2]] };
    let of: Vec<usize> = (0..n / 3).filter(|t| { let p = [at(m.idx[t * 3]), at(m.idx[t * 3 + 1]), at(m.idx[t * 3 + 2])]; let c = |k: usize| (p[0][k] + p[1][k] + p[2][k]) / 3.0; let (x, y, z) = (c(0), -c(2), c(1)); x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] && z < b[5] }).collect();
    let w = m.col.len() / (m.pos.len() / 3); let r = m.nrm.len() / (m.pos.len() / 3);
    for t in of { let base = (m.pos.len() / 3) as u32; for k in [0, 2, 1] { let i = m.idx[t * 3 + k] as usize; for c in 0..3 { let v = m.pos[i * 3 + c] - m.nrm[i * r + c] as f32 / 127.0 * 0.004; m.pos.push(v); } for c in 0..r { let v = m.nrm[i * r + c]; m.nrm.push(-v); } for c in 0..w { let v = m.col[i * w + c]; m.col.push(v); } } m.idx.extend([base, base + 1, base + 2]); }
}
/// corners nothing uses any more, left out
pub(crate) fn tidy(m: &mut Mesh) { let n = m.pos.len() / 3; let mut to = vec![u32::MAX; n]; let mut o = Mesh::default(); for &i in &m.idx { let i = i as usize; if to[i] == u32::MAX { to[i] = (o.pos.len() / 3) as u32; o.pos.extend(&m.pos[i * 3..i * 3 + 3]); o.nrm.extend(&m.nrm[i * 4..i * 4 + 4]); o.col.extend(&m.col[i * 4..i * 4 + 4]); } o.idx.push(to[i]); } *m = o; }
/// an oblong less another: what is left of it, in up to four
fn less(r: [f32; 4], h: [f32; 4]) -> Vec<[f32; 4]> { let (a, b, c, d) = (h[0].max(r[0]), h[1].max(r[1]), h[2].min(r[2]), h[3].min(r[3])); if a >= c || b >= d { return vec![r]; } [[r[0], r[1], a, r[3]], [c, r[1], r[2], r[3]], [a, r[1], c, b], [a, d, c, r[3]]].into_iter().filter(|q| q[2] - q[0] > 1e-3 && q[3] - q[1] > 1e-3).collect() }

impl Build {
    /// room made in what stands already: x, y, z from and to
    pub fn carve(&mut self, b: [f32; 6]) {
        cut(&mut self.h.solid, b); cut(&mut self.h.glass, b); let inside = |x: f32, y: f32, z: f32| x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] - 0.01 && z < b[5];
        for p in self.h.parts.iter_mut() { let at = std::mem::take(&mut p.at); for m in at.chunks_exact(16) { if !inside(m[12], -m[14], m[13]) { p.at.extend(m); } } }
        let s = std::mem::take(&mut self.h.signs); for q in s.chunks_exact(9) { if !inside(q[0], q[1], q[2]) { self.h.signs.extend(q); } } let l = std::mem::take(&mut self.h.lamps); for q in l.chunks_exact(4) { if !inside(q[0], q[1], q[2]) { self.h.lamps.extend(q); } }
        let hole = [b[0], b[1], b[3], b[4]]; let w = &mut self.h.walk;
        for q in std::mem::take(&mut w.blocks) { if q[5] <= b[2] + 0.01 || q[4] >= b[5] - 0.01 { w.blocks.push(q); continue; } let r = [q[0], q[1], q[2], q[3]]; let left = less(r, hole); if left.len() == 1 && left[0] == r { w.blocks.push(q); continue; }
            for r in left { w.blocks.push([r[0], r[1], r[2], r[3], q[4], q[5]]); } let m = [r[0].max(hole[0]), r[1].max(hole[1]), r[2].min(hole[2]), r[3].min(hole[3])]; for (z0, z1) in [(q[4], b[2]), (b[5], q[5])] { if z1 - z0 > 0.02 { w.blocks.push([m[0], m[1], m[2], m[3], z0, z1]); } } }
        for f in std::mem::take(&mut w.floors) { if f.z0 != f.z1 || f.z0 <= b[2] || f.z0 >= b[5] { w.floors.push(f); } else { w.floors.extend(less(f.r, hole).into_iter().map(|r| Floor { r, ..f })); } }
    }
    /// all of it higher or lower
    pub fn raise(&mut self, z: f32) {
        let h = &mut self.h; for m in [&mut h.solid, &mut h.glass, &mut h.roof, &mut h.sky] { for p in m.pos.chunks_exact_mut(3) { p[1] += z; } } for p in h.parts.iter_mut() { for m in p.at.chunks_exact_mut(16) { m[13] += z; } }
        for (v, n, k) in [(&mut h.signs, 9, 2), (&mut h.lamps, 4, 2), (&mut h.cams, 5, 2), (&mut h.screens, 5, 2)] { for q in v.chunks_exact_mut(n) { q[k] += z; } }
        for q in h.walk.blocks.iter_mut() { q[4] += z; q[5] += z; } for f in h.walk.floors.iter_mut() { f.z0 += z; f.z1 += z; } for e in h.moves.escs.iter_mut() { e.s.o[2] += z; } for d in h.moves.doors.iter_mut() { d.s.o[2] += z; } for r in h.shut.iter_mut() { r.0[2] += z; r.0[5] += z; } for s in h.shops.iter_mut() { s[2] += z; } for b in h.moves.belts.iter_mut() { b.c[2] += z; }
    }
    /// what bars one along a slope: an oblong between two places, its height following them
    fn bars(&mut self, x0: f32, x1: f32, y0: f32, y1: f32, z0: f32, z1: f32, h: f32) { let n = ((y1 - y0) / 2.0).ceil().max(1.0) as i32; for i in 0..n { let (a, b) = (i as f32 / n as f32, (i + 1) as f32 / n as f32); let (p, q) = (z0 + (z1 - z0) * a, z0 + (z1 - z0) * b); self.h.walk.blocks.push([x0, y0 + (y1 - y0) * a, x1, y0 + (y1 - y0) * b, p.min(q) - 0.2, p.max(q) + h]); } }

    // -------------------------------------------------------------- lifts
    /// a lift in a shaft of its own, 2.4 m square: `f` stands at the middle of its front on the map's own level, x into it. `z`: its two floors; `tops`: how high its walls go from the upper one
    pub fn lift(&mut self, f: Spot, z: [f32; 2], names: [Mark; 2], top: f32) {
        let (wide, deep) = (1.2f32, 2.42f32); let c = [f.at(0.0, -wide, 0.0), f.at(deep, wide, 0.0)]; let r = [c[0][0].min(c[1][0]), c[0][1].min(c[1][1]), c[0][0].max(c[1][0]), c[0][1].max(c[1][1])];
        self.carve([r[0] - 0.01, r[1] - 0.01, z[0] + 0.01, r[2] + 0.01, r[3] + 0.01, z[1] + 0.06]); self.carve([r[0] - 0.01, r[1] - 0.01, z[1] + 0.07, r[2] + 0.01, r[3] + 0.01, z[1] + top]);
        let (mut m, mut leaves) = (Mesh::default(), vec![]); let lift = Lift::make(&mut m, &mut leaves, f, [0.0, deep, -wide, wide], [-0.6, 0.6], z, names); let (lo, hi) = (z[0], z[1] + top);
        // (its front, out to who waits: pale glass round steel doors; the three other sides; within, dark)
        let front = Spot { o: f.o, d: [-f.d[1], f.d[0]] }; for (a, b, u, v) in [(-wide, -0.61, lo, hi), (0.61, wide, lo, hi), (-0.61, 0.61, z[0] + 2.1, z[1] - 0.25), (-0.61, 0.61, z[1] - 0.25, z[1]), (-0.61, 0.61, z[1] + 2.1, hi)] { wall(&mut m, front, a, b, u, v, PALE, PANEL); let back = Spot { o: f.at(0.05, 0.0, 0.0), d: [f.d[1], -f.d[0]] }; wall(&mut m, back, -b, -a, u, v, BLACK, PAINT); }
        for z in z { for e in [-1.0f32, 1.0] { front.boxed(&mut m, e * 0.655, 0.0, z, 0.09, 0.07, 2.19, STEEL, ANODISED); } front.boxed(&mut m, 0.0, 0.0, z + 2.1, 1.4, 0.07, 0.09, STEEL, ANODISED); }
        for (o, d, half) in [(f.at(deep / 2.0, wide, 0.0), f.d, deep / 2.0), (f.at(deep / 2.0, -wide, 0.0), [-f.d[0], -f.d[1]], deep / 2.0), (f.at(deep, 0.0, 0.0), [f.d[1], -f.d[0]], wide)] { let s = Spot { o, d }; wall(&mut m, s, -half, half, lo, hi, PALE, PANEL); wall(&mut m, Spot { o: s.at(0.0, -0.04, 0.0), d: [-d[0], -d[1]] }, -half, half, lo, hi, BLACK, PAINT); self.block(Spot { o: [o[0], o[1], lo], d }, 0.0, -0.05, half * 2.0, 0.1, hi - lo); }
        for e in [-1.0f32, 1.0] { self.block(Spot { o: [front.o[0], front.o[1], lo], d: front.d }, e * 0.9, -0.05, 0.6, 0.1, hi - lo); } self.block(Spot { o: [front.o[0], front.o[1], z[0] + 2.2], d: front.d }, 0.0, -0.05, 1.2, 0.1, z[1] - z[0] - 2.5);
        for z in z { let p = f.at(Lift::cabin(0.0), 0.0, z + 2.6); self.lamp(p, 2); let q = Spot { o: [front.o[0], front.o[1], z], d: front.d }; if top > 2.8 { q.boxed(&mut m, 0.0, 0.03, 2.42, 1.3, 0.06, 0.36, BLACK, SATIN); self.sign(q, 0.0, 0.065, 2.6, 1.2, 0.3, 291); } }
        self.h.lifts.push(Bank { lift, leaves, solid: m, told: false });
    }

    // -------------------------------------------------------------- arrivals up to departures
    /// the way up by the hall's east corner, under the kerb's end: two escalators and two flights to a landing half way, two lifts; open to the greeters below and to the hall by its doors above
    pub fn link(&mut self) {
        let [x0, y0, x1, y1] = LINK; let half = DOWN / 2.0; let roof = 3.9; let run = length(-half); let turn = EDGE + run; let low = -0.42;
        self.carve([x0 - 0.1, DEEP + 0.5, -0.4, X1 + 0.1, FRONT, 0.1]); self.carve([BAY1 - 0.2, 42.7, 0.0004, BAY1 + 0.7, 51.2, 2.9]);
        let rect = |m: &mut Mesh, r: [f32; 4]| { flat(m, r, 0.0, CREAM, SLAB); over(m, r, low, WHITE, CEILING); }; let m = &mut self.h.solid;
        rect(m, [x0 - 0.1, DEEP + 0.5, EDGE, FRONT]); flat(m, [BAY1 - 0.4, DEEP + 0.5, BAY1 + 0.05, FRONT - 0.3], -0.003, CREAM, SLAB); flat(m, [x0, y0, x1, y1], DOWN, CREAM, SLAB); flat(m, [turn, y0, x1, y1], half, CREAM, SLAB); over(m, [turn, y0, x1, y1], half - 0.3, WHITE, CEILING); over(m, [BAY1, y0, x1, y1], roof, WHITE, CEILING);
        for (x, z, t, d) in [(EDGE, 0.0, 0.42f32, [0.0f32, -1.0f32]), (turn, half, 0.3, [0.0, 1.0])] { let s = Spot { o: [x, (y0 + y1) / 2.0, 0.0], d }; let h = (y1 - y0) / 2.0; wall(m, s, -h, h, z - t, z, WHITE, SATIN); }
        // its walls: pale panels inside and out, triangles on the long one
        let (cx, cy, hx, hy) = ((x0 + x1) / 2.0, (y0 + y1) / 2.0, (x1 - x0) / 2.0, (y1 - y0) / 2.0); let back = Spot { o: [cx, y0, 0.0], d: [1.0, 0.0] }; let near = Spot { o: [cx, y1, 0.0], d: [-1.0, 0.0] }; let end = Spot { o: [x1, cy, 0.0], d: [0.0, 1.0] };
        for (s, h, u, v) in [(back, hx, 0.24, 0.0), (near, hx, 0.0, 0.24), (end, hy, 0.24, 0.24)] { wall(m, s, -h, h, DOWN, roof, PALE, PANEL); wall(m, Spot { o: s.at(0.0, -0.24, 0.0), d: [-s.d[0], -s.d[1]] }, -h - u, h + v, DOWN, low, PALE, PANEL); wall(m, Spot { o: s.at(0.0, 0.012, 0.0), d: s.d }, -h, h, DOWN, DOWN + 0.14, BLACK, SATIN); }
        for (s, h) in [(back, hx), (near, hx), (end, hy)] { self.block(Spot { o: [s.o[0], s.o[1], DOWN], d: s.d }, 0.0, -0.12, 2.0 * h + 0.5, 0.24, roof - DOWN); } facets(&mut self.h.solid, end, 0.0, 0.05, half + 1.2, 9.6, 5.4, (12, 7), 201); facets(&mut self.h.solid, back, 5.2, 0.05, DOWN + 0.8, 5.6, 2.8, (8, 4), 202);
        for y in [y0, y1] { self.h.solid.quad([[x0, y, DOWN], [x0, y + if y > 45.0 { 0.24 } else { -0.24 }, DOWN], [x0, y + if y > 45.0 { 0.24 } else { -0.24 }, low], [x0, y, low]].map(|p| p), WHITE, SATIN); self.h.solid.quad([[x0, y + if y > 45.0 { 0.24 } else { -0.24 }, DOWN], [x0, y, DOWN], [x0, y, low], [x0, y + if y > 45.0 { 0.24 } else { -0.24 }, low]], WHITE, SATIN); }
        // (the hall's side of the opening: what is over it, and its two sides)
        { let s = Spot { o: [BAY1 + 0.02, 0.0, 0.0], d: [0.0, -1.0] }; let m = &mut self.h.solid; wall(m, s, -FRONT, -51.2, 0.0, roof, PALE, PANEL); wall(m, s, -42.7, -DEEP, 0.0, roof, PALE, PANEL); wall(m, s, -51.2, -42.7, 2.9, roof, PALE, PANEL); for y in [42.7, 51.2] { HERE.boxed(m, BAY1, y, 0.0, 0.3, 0.14, 2.96, WHITE, SATIN); } HERE.boxed(m, BAY1, 46.95, 2.88, 0.3, 8.64, 0.1, WHITE, SATIN); }
        // up: escalator and stair to the landing, and back over themselves to the hall
        let foot = |y: f32| Spot { o: [EDGE, y, DOWN], d: [0.0, -1.0] }; let then = |y: f32| Spot { o: [turn, y, half], d: [0.0, 1.0] };
        self.escalator(foot(51.2), -half, true); self.escalator(then(49.35), -half, true); self.stairs(foot(47.2), 1.9, -half, run); self.stairs(then(44.95), 1.9, -half, run);
        self.stand([BAY1 - 0.2, DEEP + 0.5, EDGE, FRONT - 0.4], 0.0, 0.0, 0); self.stand([turn, y0, x1, y1], half, half, 0); self.stand([x0, y0, x1, y1], DOWN, DOWN, 0); self.h.walk.blocks.push([turn, y0, x1, y1, half - 0.35, half - 0.02]);
        for (a, b) in [([EDGE, 50.25, 0.0], [EDGE, y1, 0.0]), ([EDGE, 46.05, 0.0], [EDGE, 48.4, 0.0]), ([EDGE, y0, 0.0], [EDGE, 43.85, 0.0]), ([turn, y0, half], [turn, 43.85, half])] { self.rail(a, b); }
        // the lifts, by the landing's inner wall
        for x in [39.1f32, 41.9] { self.lift(Spot { o: [x, 42.5, 0.0], d: [0.0, -1.0] }, [DOWN, 0.0], [Mark::G, Mark::One], 3.6); }
        self.carve([36.0, 50.3, -0.5, 36.01, 50.31, -0.4]);
        for (x, y) in [(39.2f32, 45.4f32), (41.6, 45.4), (39.2, 49.6), (41.6, 49.6)] { self.down(x, y, roof, true); self.down(x, y, low, true); } for x in [46.6, 49.4, 52.2] { for y in [44.9, 48.2, 51.2] { self.down(x, y, roof, true); } self.down(x, 41.8, roof, true); } self.down(54.3, 46.2, half - 0.3, true);
        // what it says: up to the flights, from the greeters' side; down to who is landing, from the hall's
        let g = Spot { o: [x0 - 0.06, 46.4, 0.0], d: [0.0, 1.0] }; { let m = &mut self.h.solid; wall(m, Spot { o: [x0 - 0.02, 46.2, 0.0], d: [0.0, 1.0] }, -6.2, 6.2, low - 0.16, 0.0, NAVY, SATIN); g.boxed(m, 0.0, -0.02, DOWN + 3.6, 5.3, 0.12, 0.72, BLACK, SATIN); for e in [-2.0, 2.0] { rod(m, g.at(e, -0.02, DOWN + 4.3), g.at(e, -0.02, low), 0.016, 5, STEEL, SATIN); } } self.sign(g, 0.0, 0.045, DOWN + 3.96, 5.2, 0.62, 292);
        let h = Spot { o: [BAY1 - 0.02, 46.95, 0.0], d: [0.0, 1.0] }; h.boxed(&mut self.h.solid, 0.0, 0.05, 3.02, 5.0, 0.12, 0.6, BLACK, SATIN); self.sign(h, 0.0, 0.115, 3.32, 4.8, 0.52, 293);
        for (x, y, z) in [(52.0, 41.2, DOWN), (48.0, 41.2, DOWN), (43.9, 40.9, 0.0)] { self.put("pot", HERE, x, y, z); self.block(Spot { o: [0.0, 0.0, z], d: [1.0, 0.0] }, x, y, 0.6, 0.6, 1.2); } self.put("bin", HERE, 38.0, 51.9, 0.0);
    }

    // -------------------------------------------------------------- off the aircraft
    /// the upper floor of arrivals along the apron: in off the bridges, by the windows, to the balcony over the passport hall; the building's face to the apron
    pub fn upper(&mut self) {
        let z = UPPER; let lid = -0.5; let (pale, floor, end): (C, C, f32) = ([240, 240, 237], [198, 195, 189], 188.0); let (out, back) = (-55.0, -49.5);
        self.carve([43.6, -54.9, z + 0.01, 44.4, -40.1, lid]); self.carve([-33.4, -39.9, z + 0.01, -32.6, -35.3, lid]);
        for (r, s) in [([44.0, out, end, back], 1), ([44.0, back, 50.0, -40.0], 1), ([-end, out, -33.0, back], -1), ([-39.0, back, -33.0, -35.2], -1)] { let m = &mut self.h.solid; flat(m, r, z, floor, FLAG); over(m, r, lid, pale, CEILING); self.stand(r, z, z, 0); let _ = s; }
        for (a, b) in [(44.0, end), (-end, -33.0)] { let s = Spot { o: [(a + b) / 2.0, out, 0.0], d: [1.0, 0.0] }; let h = (b - a) / 2.0; let m = &mut self.h.solid; wall(m, s, -h, h, z, -2.95, PALE, PANEL); wall(m, s, -h, h, -1.05, lid, pale, PAINT); let n = (2.0 * h / 1.9).round() as i32; for i in 0..=n { s.boxed(m, -h + 2.0 * h * i as f32 / n as f32, 0.0, -2.95, if i % 4 == 0 { 0.2 } else { 0.07 }, 0.18, 1.9, [52, 55, 60], SATIN); } self.h.glass.quad([s.at(h, 0.0, -2.95), s.at(-h, 0.0, -2.95), s.at(-h, 0.0, -1.05), s.at(h, 0.0, -1.05)], GLASS, 0); rod(&mut self.h.solid, s.at(-h, 0.18, z + 1.0), s.at(h, 0.18, z + 1.0), 0.025, 8, STEEL, ANODISED); self.block(Spot { o: [s.o[0], out, z], d: s.d }, 0.0, -0.1, 2.0 * h, 0.24, 2.8); }
        let high = lid - z; let level = |x: f32, y: f32, d: [f32; 2]| Spot { o: [x, y, z], d }; let (e, w): ([f32; 2], [f32; 2]) = ([0.0, 1.0], [0.0, -1.0]);
        for (s, h) in [(level((50.0 + end) / 2.0, back, [-1.0, 0.0]), (end - 50.0) / 2.0), (level(50.0, (back - 40.0) / 2.0, e), 4.75), (level(47.0, -40.0, [-1.0, 0.0]), 3.0), (level(end, (out + back) / 2.0, e), 2.75), (level(-(39.0 + end) / 2.0, back, [-1.0, 0.0]), (end - 39.0) / 2.0), (level(-39.0, (back - 35.2) / 2.0, w), 7.15), (level(-36.0, -35.2, [-1.0, 0.0]), 3.0), (level(-end, (out + back) / 2.0, w), 2.75), (level(-33.02, -47.5, e), 7.5)] { self.solid(s, -h, h, high, pale, PAINT); }
        for (x, y, id) in [(60.0f32, back + 0.0, 256u32), (76.0, back, 258), (-62.0, back, 257), (-80.0, back, 256)] { let s = level(x, y, [-1.0, 0.0]); s.boxed(&mut self.h.solid, 0.0, 0.015, 0.75, 4.1, 0.03, 1.9, BLACK, SATIN); self.sign(s, 0.0, 0.04, 1.7, 3.3, 1.82, id); }
        for (a, b) in [(46.0f32, end), (-end, -35.0)] { let n = ((b - a) / 6.0) as i32; for i in 0..n { let x = a + (b - a) * (i as f32 + 0.5) / n as f32; self.strip(x, -52.2, lid, 3.4, 0.24); self.lamp([x, -52.2, lid - 0.08], 2); } } for (x, y) in [(47.0, -46.0), (47.0, -42.0), (-36.0, -46.0), (-36.0, -42.0), (-36.0, -38.0)] { self.strip(x, y, lid, 2.4, 0.24); self.lamp([x, y, lid - 0.08], 2); }
        for (x, d) in [(50.6f32, [0.0f32, 1.0f32]), (70.0, [0.0, 1.0]), (-42.0, [0.0, -1.0]), (-68.0, [0.0, -1.0])] { let s = Spot { o: [x, -52.2, z], d }; self.hung(s, 0.0, 2.24, 3.0, 0.40, 241, 241, high); }
        // the face to the apron, all along: blue and white panels under the windows, a white band over them
        { let m = &mut self.h.solid; let s = Spot { o: [0.0, out - 0.28, 0.0], d: [-1.0, 0.0] }; wall(m, s, -end - 2.0, end + 2.0, DOWN, -2.95, [206, 212, 214], PANEL); wall(m, s, -end - 2.0, end + 2.0, -1.05, 0.0, [226, 230, 232], PANEL); for i in 0..47 { let x = -184.0 + i as f32 * 8.0; let c: [C; 3] = [[30, 78, 156], [88, 142, 206], NAVY]; s.boxed(m, -x, 0.02, DOWN, 1.2, 0.05, 4.5, c[(i * 2 % 3) as usize], PANEL); }
          for (u, v) in [(-2.95f32, 1.0f32), (-1.05, -1.0)] { let q = [[-end, out - 0.28, u], [end, out - 0.28, u], [end, out, u], [-end, out, u]]; m.quad(if v > 0.0 { q } else { [q[3], q[2], q[1], q[0]] }, [200, 204, 206], SATIN); } }
        for i in 0..6 { let (c, d) = (crate::bridges::landing(i) - crate::bridges::wide(i), crate::bridges::landing(i) + crate::bridges::wide(i)); self.carve([c, out - 0.4, z + 0.01, d, out + 0.3, z + 2.42]); let m = &mut self.h.solid; for x in [c - 0.07, d + 0.07] { HERE.boxed(m, x, out - 0.058, z, 0.14, 0.472, 2.5, [52, 55, 60], SATIN); } HERE.boxed(m, (c + d) / 2.0, out - 0.058, z + 2.42, d - c + 0.28, 0.472, 0.08, [52, 55, 60], SATIN); flat(m, [c, out - 0.28, d, out + 0.01], z + 0.002, [86, 90, 96], CARPET); self.stand([c, out - 0.4, d, out + 0.1], z, z, 0); let g = crate::bridges::GATES[i]; self.carve([g - 1.2, out - 0.4, -0.3, g + 1.2, out - 0.2, 0.05]); }
        // the lift down to the passport hall: a bay under the balcony for who waits at its foot
        self.carve([36.5, -52.6, DOWN + 0.01, 43.7, -49.7, UPPER - 1.0]); { let m = &mut self.h.solid; for (x, y, d, h) in [(43.7f32, -51.15f32, [0.0f32, 1.0f32], 1.45f32), (40.25, -49.7, [-1.0, 0.0], 3.45), (40.25, -52.6, [1.0, 0.0], 3.45)] { let s = Spot { o: [x, y, DOWN], d }; wall(m, s, -h, h, 0.0, -UPPER - 1.0 - 0.0 - DOWN - 2.0 * -UPPER, PALE, PANEL); } over(m, [36.8, -52.6, 43.7, -49.7], UPPER - 1.0, pale, CEILING); }
        self.stand([36.0, -55.0, 43.8, -49.6], DOWN, DOWN, 0); for x in [38.6, 42.3] { self.down(x, -51.1, UPPER - 1.0, true); } self.lift(Spot { o: [42.35, -52.6, 0.0], d: [0.0, -1.0] }, [DOWN, UPPER], [Mark::G, Mark::One], 2.5);
    }
}
/// a shape handed over once
#[wasm_bindgen]
pub struct Piece(Mesh);
#[wasm_bindgen]
impl Piece {
    pub fn positions(&self) -> Vec<f32> { self.0.pos.clone() }
    pub fn normals(&self) -> Vec<i8> { self.0.nrm.clone() }
    pub fn colours(&self) -> Vec<u8> { self.0.col.clone() }
    pub fn index(&self) -> Vec<u32> { self.0.idx.clone() }
}
#[wasm_bindgen]
impl Hall {
    /// another part's floors, what stands on them and its lifts walked with this one's: the terminal is one building
    pub fn join(&mut self, o: &mut Hall) { self.lifts.append(&mut o.lifts); let w = &mut self.walk; w.blocks.extend(&o.walk.blocks); w.floors.extend(&o.walk.floors); w.ramps.append(&mut o.walk.ramps); w.sides.extend(&o.walk.sides); for k in 0..2 { w.area[k] = w.area[k].min(o.walk.area[k]); w.area[k + 2] = w.area[k + 2].max(o.walk.area[k + 2]); } w.sort(); }
    /// where its plants stand, a matrix each: 0 a metre of the mall's hedge (along the islands' tops, in the troughs), 1 and 2 the two strelitzias in the gallery's pots, 3 a fern in the tall vases, 4 the monstera in its own pot
    pub fn greens(&self, kind: usize) -> Vec<f32> {
        let mut o = vec![]; for p in &self.parts { for (i, m) in p.at.chunks_exact(16).enumerate() {
            let (k, up, size) = match p.name { "hedge" => (0, 0.0, [1.1, 0.5, 0.36]), "bush" => (0, 0.0, [1.0, 0.85, 0.62]), "pot" => (1 + i % 2, 0.62, [1.0; 3]), "vase" => (3, 0.77, [0.9; 3]), "monstera" => (4, 0.0, [1.0; 3]), _ => continue }; if k != kind { continue; }
            // (no two turned or grown alike)
            let (a, g) = if k == 0 { (0.0, 1.0) } else { (i as f32 * 2.4, 0.9 + 0.2 * ((i * 7 % 5) as f32 / 4.0)) }; let (sn, cs) = a.sin_cos();
            for c in 0..3 { for r in 0..3 { let v = match c { 0 => m[r] * cs - m[8 + r] * sn, 1 => m[4 + r], _ => m[r] * sn + m[8 + r] * cs }; o.push(v * size[c] * g); } o.push(0.0); } o.extend([m[12] + m[4] * up, m[13] + m[5] * up, m[14] + m[6] * up, 1.0]); } } o
    }
    /// where a part with no shape of its own stands, a matrix each: the mall's models are drawn there
    pub fn places_of(&self, name: &str) -> Vec<f32> { self.parts.iter().filter(|p| p.name == name).flat_map(|p| p.at.iter().copied()).collect() }
    /// the mall's branches: nine numbers each (gallery.rs `shop`)
    pub fn shops(&self) -> Vec<f32> { self.shops.iter().flatten().copied().collect() }
    /// what stands in them, walked round too: from, to and the floor (accra-mall lib.rs `branch_walls`)
    pub fn stands(&mut self, s: &[f32]) { self.walk.blocks.extend(s.chunks_exact(5).map(|q| [q[0].min(q[2]) - 0.02, q[1].min(q[3]) - 0.02, q[0].max(q[2]) + 0.02, q[1].max(q[3]) + 0.02, q[4] - 0.1, q[4] + 2.2])); self.walk.sort(); }
    /// an eye in a room whose door is shut: as far as it can see there (m); 0 where it sees on
    pub fn shut_in(&self, x: f32, y: f32, z: f32) -> f32 { self.shut.iter().find(|(b, d)| x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] && z < b[5] && self.moves.doors[*d].open < 0.002).map_or(0.0, |(b, _)| { let far = |a: f32, p: f32, q: f32| (a - p).abs().max((a - q).abs()); far(x, b[0], b[3]).hypot(far(y, b[1], b[4])).hypot(far(z, b[2], b[5])) + 0.4 }) }
    pub fn lifts(&self) -> usize { self.lifts.len() }
    pub fn lift_leaves(&self, i: usize) -> usize { self.lifts[i].leaves.len() }
    /// a lift's own shapes: 0 its shaft, then its leaves (the last of them the cabin's own fittings), then what lights up
    pub fn lift_piece(&mut self, i: usize, k: usize) -> Piece { let b = &mut self.lifts[i]; let n = b.leaves.len(); Piece(std::mem::take(if k == 0 { &mut b.solid } else if k <= n { &mut b.leaves[k - 1].metal } else { &mut b.lift.signs[k - 1 - n].1 })) }
    pub fn lift_signs(&self, i: usize) -> Vec<u8> { self.lifts[i].lift.signs.iter().map(|s| s.0 as u8).collect() }
    /// the leaf that is the cabin
    pub fn lift_car(&self, i: usize) -> usize { self.lifts[i].leaves.iter().position(|l| l.shop == CAR).unwrap_or(0) }
    pub fn lift_lit(&self, i: usize) -> u32 { self.lifts[i].lift.lit() }
    pub fn leaf_place(&self, i: usize, k: usize) -> Vec<f32> { self.lifts[i].leaves[k].place().to_vec() }
    /// where the cabin's model stands when it is at the lower floor (src/mall/home.ts `lift`), and the lift's middle
    pub fn lift_cabin(&self, i: usize) -> Vec<f32> { let l = &self.lifts[i].lift; let f = l.frame; let p = f.at(Lift::cabin(0.0), 0.0, l.z[0] + 0.002); faces(p, [-f.d[0], -f.d[1]], [1.0, 0.98, 1.0]).to_vec() }
    /// the lifts `dt` later, who is about at `who` (x, y, z of their feet): each leaf that moved, as its lift, its number and its place (18 numbers)
    pub fn lifts_step(&mut self, dt: f32, who: &[f32]) -> Vec<f32> {
        let mut o = vec![]; let w = &mut self.walk; w.live.clear(); w.cars.clear();
        for (i, b) in self.lifts.iter_mut().enumerate() {
            b.lift.step(dt, &mut b.leaves, who); let stirs = b.lift.stirs(&b.leaves) || !b.told; b.told = true;
            for (k, l) in b.leaves.iter_mut().enumerate() { let (was, z) = (l.open, l.o[2]); if l.shop != CAR { l.glide(dt); } if l.open != was || (stirs && l.shop < LANDING) || z != l.o[2] { o.extend([i as f32, k as f32]); o.extend(l.place()); } }
            // (shut doors bar the way at their own floor; the cabin's floor carries)
            let f = b.lift.frame; for l in b.leaves.iter().filter(|l| l.shop == LANDING && l.open < l.w * 0.6) { let (p, q) = (f.at(0.02, -0.62, 0.0), f.at(0.14, 0.62, 0.0)); w.live.push([p[0].min(q[0]), p[1].min(q[1]), p[0].max(q[0]), p[1].max(q[1]), l.o[2], l.o[2] + 2.2]); }
            let (p, q) = (f.at(0.0, -1.2, 0.0), f.at(2.42, 1.2, 0.0)); let e = 0.06; w.cars.push(([p[0].min(q[0]) - e, p[1].min(q[1]) - e, p[0].max(q[0]) + e, p[1].max(q[1]) + e], b.lift.at));
        }
        o
    }
    /// the lift's button looked at, or the one a hand near it would press (its lift times 16, and which): -1 none
    #[allow(clippy::too_many_arguments)]
    pub fn lift_aim(&self, x: f32, y: f32, z: f32, dx: f32, dy: f32, dz: f32) -> i32 { let m = |f: &dyn Fn(&Bank) -> i32| self.lifts.iter().enumerate().find_map(|(i, b)| { let k = f(b); (k >= 0).then(|| i as i32 * 16 + k) }); m(&|b| b.lift.aim(&b.leaves, x, y, z + 1.64, dx, dy, dz)).or_else(|| m(&|b| b.lift.near(x, y, z))).unwrap_or(-1) }
    pub fn lift_press(&mut self, k: usize) { if let Some(b) = self.lifts.get_mut(k / 16) { b.lift.press(k % 16); } }
    /// does the lift stand open at one's own floor, or is one in it (what the page says)
    pub fn lift_in(&self, x: f32, y: f32, z: f32) -> bool { self.lifts.iter().any(|b| { let (t, v) = b.lift.tv(x, y); b.lift.under(t, v, z).is_some() }) }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use accra_rooms::lift::GO;
    pub fn whole(level: u8) -> Hall { let mut h = Hall::new(0, level); for k in 1..3 { h.join(&mut Hall::new(k, level)); } h.lifts_step(0.0, &[]); h }
    /// one walks from place to place, carried where the floor carries
    pub fn go(h: &mut Hall, p: &mut [f32; 3], to: &[[f32; 2]]) {
        for t in to { let mut n = 0; while (p[0] - t[0]).hypot(p[1] - t[1]) > 0.35 { let (dx, dy) = (t[0] - p[0], t[1] - p[1]); let l = dx.hypot(dy); let q = h.step(p[0], p[1], p[2], dx / l * 0.1, dy / l * 0.1, 0.28); *p = [q[0], q[1], q[2]]; h.lifts_step(0.06, p); n += 1; assert!(n < 1100, "stuck at {p:?} on the way to {t:?}"); } }
    }
    fn ride(h: &mut Hall, p: &mut [f32; 3], inn: [f32; 2], out: [f32; 2], z: f32) {
        let k = h.lift_aim(p[0], p[1], p[2], 0.0, 0.0, 1.0); assert!(k >= 0, "no button at {p:?}"); h.lift_press(k as usize); for _ in 0..900 { h.lifts_step(1.0 / 30.0, p); if h.walk.cars[k as usize / 16].1 == p[2] && !h.walk.live.iter().any(|b| b[4] == p[2] && (b[0] - p[0]).hypot(b[1] - p[1]) < 4.0 && inn[0] > b[0] - 1.0 && inn[0] < b[2] + 1.0) { break; } }
        go(h, p, &[inn]); assert!(h.lift_in(p[0], p[1], p[2]), "not in the cabin at {p:?}"); let k = k / 16 * 16 + GO as i32 + (z > p[2]) as i32; h.lift_press(k as usize); for _ in 0..900 { h.lifts_step(1.0 / 30.0, p); let q = h.step(p[0], p[1], p[2], 0.0, 0.0, 0.28); *p = [q[0], q[1], q[2]]; } assert!((p[2] - z).abs() < 0.05, "rode to {}", p[2]); h.lift_press(k as usize / 16 * 16 + 4); for _ in 0..60 { h.lifts_step(1.0 / 30.0, p); } go(h, p, &[out]);
    }
    /// off the aircraft, by the upper corridor to the balcony, down, through arrivals, and up again to the check-in hall: on foot all of it
    #[test]
    fn from_the_aircraft_to_the_greeters_and_up_to_departures() {
        let mut h = whole(1); let d = crate::bridges::door(4); let l = crate::bridges::landing(4); let mut p = [d[0] - 0.2, d[1], crate::bridges::SILL]; go(&mut h, &mut p, &[[d[0] - 2.4, d[1] + 0.5], [crate::bridges::GATES[4] + 1.4, -85.8], [l, -82.5], [l, -56.0], [l, -52.2], [80.0, -52.2], [47.0, -52.2], [41.0, -50.0], [38.2, -46.0], [38.2, -45.3]]); assert!((p[2] - UPPER).abs() < 0.05, "{p:?}");
        go(&mut h, &mut p, &[[26.0, -45.3], [22.0, -49.0], [7.8, -49.0], [7.8, -33.0], [8.0, -28.0], [17.0, -26.0], [17.0, -21.0], [13.5, -14.0], [13.5, 15.0], [1.5, 23.0], [-4.0, 26.5], [-5.6, 36.0], [-5.6, 42.0]]); assert!((p[2] - DOWN).abs() < 0.05, "{p:?}");
        go(&mut h, &mut p, &[[0.0, 46.0], [30.0, 50.0], [43.4, 47.2], [54.2, 47.2], [54.3, 44.95], [43.0, 44.95]]); assert!(p[2].abs() < 0.05, "{p:?}"); go(&mut h, &mut p, &[[39.5, 47.0], [34.0, 47.0]]); assert!(p[2].abs() < 0.05);
        // (and by the escalators)
        let mut p = [43.0f32, 51.2, DOWN]; go(&mut h, &mut p, &[[54.2, 51.2], [54.3, 49.35], [43.0, 49.35]]); assert!(p[2].abs() < 0.05, "{p:?}");
    }
    /// everywhere one can walk to from a place, a metre at a time
    fn flood(h: &Hall, from: [f32; 3]) -> (Vec<[f32; 3]>, Vec<[f32; 3]>) {
        let mut seen = std::collections::HashSet::new(); let (mut todo, mut all, mut bad) = (std::collections::VecDeque::from([from]), vec![], vec![]);
        while let Some(p) = todo.pop_front() { if !seen.insert([p[0].round() as i32, p[1].round() as i32, (p[2] * 1.3).round() as i32]) { continue; } all.push(p); if !h.walk.floors.iter().any(|f| f.at(p[0], p[1]).is_some_and(|z| (z - p[2]).abs() < 0.02)) && !h.walk.ramps.iter().any(|f| f.at(p[0], p[1]).is_some_and(|z| (z - p[2]).abs() < 0.02)) && !h.walk.cars.iter().any(|c| (c.1 - p[2]).abs() < 0.02) { bad.push(p); continue; }
            for (dx, dy) in [(1.0, 0.0), (-1.0, 0.0), (0.0, 1.0), (0.0, -1.0)] { let mut q = p; for _ in 0..10 { let r = h.step(q[0], q[1], q[2], dx / 10.0, dy / 10.0, 0.28); if q[2] - r[2] > 0.5 { bad.push(q); break; } q = [r[0], r[1], r[2]]; } todo.push_back(q); } }
        (all, bad)
    }
    /// every part of the terminal from its kerb, on foot and by the stairs; and nowhere on the way a floor that is not there
    #[test]
    fn every_room_from_the_kerb() {
        let h = whole(1); let (all, bad) = flood(&h, [17.0, 55.0, 0.0]); println!("{} places", all.len()); let mut miss = vec![];
        for (name, x, y, z) in [("check-in", 8.0f32, 30.0f32, 0.0f32), ("men, hall west", -47.0, -3.0, 0.0), ("women, hall west", -41.5, -3.0, 0.0), ("men, hall east", 27.0, -3.0, 0.0), ("women, hall east", 32.5, -3.0, 0.0), ("gallery", 10.0, -5.0, UP), ("gallery shop", 4.0, -10.0, UP), ("gallery lift", 46.9, -1.9, UP), ("camera room", 60.0, 19.0, 0.0), ("passport control", 0.0, -12.0, 0.0), ("security", 0.0, -20.0, 0.0), ("duty free", -45.0, -33.0, 0.0), ("the pier", 50.0, -46.0, 0.0),
            ("bridge C2", crate::bridges::door(0)[0] - 1.5, crate::bridges::door(0)[1], -3.2), ("aircraft at C4", crate::bridges::door(2)[0] - 0.5, crate::bridges::door(2)[1], crate::bridges::SILL), ("aircraft at C6", crate::bridges::door(4)[0] - 0.5, crate::bridges::door(4)[1], crate::bridges::SILL), ("second bridge at C7", 208.5, -89.2, -3.2), ("off the aircraft", crate::bridges::landing(3), -70.0, -2.5), ("upper corridor east", 180.0, -52.0, UPPER), ("upper corridor west", -180.0, -52.0, UPPER), ("the last gate", 183.0, -46.0, 0.0), ("bus lounge east", 155.0, -48.8, DOWN), ("bus lounge west", -155.0, -48.8, DOWN), ("clinic", 169.0, -36.0, 0.0), ("prayer room", 179.5, -36.0, 0.0), ("lost and found", -50.0, 27.5, DOWN), ("the apron", 120.0, -140.0, DOWN), ("cabin of the one away", crate::busway::STANDS[0][0], crate::busway::STANDS[0][1] - 15.0, DOWN + 2.32), ("the jumbo's door", crate::busway::TRUCK[0] + 6.5, crate::busway::TRUCK[1], DOWN + 5.47), ("far toilets", 133.5, -36.5, 0.0), ("upper toilets", -73.0, -46.5, UPPER), ("balcony", 20.0, -37.5, UPPER), ("passport hall", 0.0, -30.0, DOWN), ("belts", 13.5, 0.0, DOWN), ("toilets, arrivals", -57.5, -9.5, DOWN), ("greeters", 0.0, 50.0, DOWN), ("link, below", 41.0, 47.0, DOWN), ("link, half way", 54.0, 47.0, DOWN / 2.0), ("link, above", 41.0, 47.0, 0.0), ("foot of the arrivals lift", 42.3, -51.2, DOWN), ("head of the arrivals lift", 42.3, -51.2, UPPER)] {
            if !all.iter().any(|p| (p[0] - x).hypot(p[1] - y) < 1.3 && (p[2] - z).abs() < 0.4) { let mut at = all.iter().filter(|p| (p[2] - z).abs() < 0.6).map(|p| ((p[0] - x).hypot(p[1] - y), *p)).collect::<Vec<_>>(); at.sort_by(|a, b| a.0.total_cmp(&b.0)); miss.push((name, at.first().copied())); } }
        assert!(miss.is_empty(), "cannot be walked to: {miss:#?}"); let mut sum = std::collections::BTreeMap::new(); for p in &bad { *sum.entry([(p[0] / 3.0).round() as i32 * 3, (p[1] / 3.0).round() as i32 * 3, p[2].round() as i32]).or_insert(0) += 1; } assert!(bad.is_empty(), "{} places with no floor: {sum:?} {bad:?}", bad.len());
    }
    /// a shop that is modelled is one that can be walked into (CLAUDE.md, "A room nobody can enter is a fake room")
    #[test]
    fn no_shop_is_made_that_nobody_can_enter() {
        let h = whole(1); let (all, _) = flood(&h, [17.0, 55.0, 0.0]); let v = h.shops(); assert!(v.len() >= 9); let mut miss = vec![];
        for s in v.chunks_exact(9) { let q = [s[0] + s[4] * s[6] * 0.5, s[1] - s[3] * s[6] * 0.5]; if !all.iter().any(|p| (p[0] - q[0]).hypot(p[1] - q[1]) < 1.5 && (p[2] - s[2]).abs() < 0.4) { miss.push((s[8] as i32, s[0], s[1], s[2], s[5], s[6])); } }
        println!("{} shops", v.len() / 9); assert!(miss.is_empty(), "nobody can enter: {miss:?}");
    }
    /// what is drawn: one's own part, and another only through an opening one looks at
    #[test]
    fn what_is_seen() {
        for (p, k) in [([17.0f32, 44.0, 0.0], 0u8), ([0.0, -10.0, 0.0], 2), ([0.0, 50.0, DOWN], 1), ([41.0, 47.0, DOWN], 0), ([54.0, 47.0, DOWN / 2.0], 0), ([0.0, -5.0, UP], 0), ([-45.0, -4.0, 0.0], 0), ([60.0, -52.0, UPPER], 1), ([34.0, -70.0, -2.0], 2), ([37.0, -70.0, -2.5], 2), ([38.0, -54.0, UPPER], 1)] { assert_eq!(place_at(p[0], p[1], p[2]), k, "{p:?}"); }
        // (an eye at the kerb doors looking along +y, a wide picture: forward is the world's -z)
        let look = |x: f32, y: f32, z: f32, s: f32| { let (f, n) = (1.0f32, 0.1f32); let mut m = [0.0f32; 16]; m[0] = s * f; m[5] = f; m[10] = -s; m[11] = -s; m[12] = -s * x; m[13] = -z; let e = [x, z, -y]; m[14] = s * e[2] - 2.0 * n; m[15] = s * e[2]; m };
        assert_eq!(seen(0.0, 30.0, 1.6, &look(0.0, 30.0, 1.6, 1.0)) & 4, 0, "the gates are behind"); assert_eq!(seen(0.0, 30.0, 1.6, &look(0.0, 30.0, 1.6, -1.0)) & 4, 4, "passport control is ahead");
    }
    /// from a gate down to the bus lounge, over the apron, up its stairs and to the last row; the same to the jumbo's door; and off a bridge into the flight deck
    #[test]
    fn one_gets_aboard() {
        let mut h = whole(1); let z = crate::busway::STANDS[0]; let mut p = [163.0f32, -42.0, 0.0]; go(&mut h, &mut p, &[[162.3, -38.0], [162.3, -35.55], [144.5, -35.55], [144.0, -42.0], [149.0, -43.5], [149.0, -57.5], [z[0] - 4.0, -60.0], [z[0] - 4.0, z[1] - 4.786], [z[0], z[1] - 4.786], [z[0], z[1] - 24.0]]); assert!((p[2] - DOWN - 2.32).abs() < 0.03, "{p:?}");
        let t = crate::busway::TRUCK; let mut p = [-163.0f32, -42.0, 0.0]; go(&mut h, &mut p, &[[-162.3, -38.0], [-162.3, -33.1], [-144.0, -33.1], [-144.0, -42.0], [-149.0, -43.5], [-149.0, -57.5], [t[0] - 5.5, -62.0], [t[0] - 5.5, t[1]], [t[0] + 6.6, t[1]]]); assert!((p[2] - DOWN - 5.47).abs() < 0.03, "{p:?}");
        for i in crate::bridges::MANNED { let d = crate::bridges::door(i); let mut p = [d[0] - 2.0, d[1], crate::bridges::SILL]; go(&mut h, &mut p, &[[d[0], d[1] - 0.08], [d[0] + 1.55, d[1] - 0.08], [d[0] + 1.55, d[1] + 1.3]]); go(&mut h, &mut p, &[[d[0] + 1.55, d[1] - 20.0]]); assert!((p[2] - DOWN - 2.32).abs() < 0.03, "{p:?}"); }
    }
    /// every lift, both ways
    #[test]
    fn every_lift_goes() {
        let mut h = whole(1); assert_eq!(h.lifts.len(), 6); let mut p = [42.3f32, -51.2, DOWN]; ride(&mut h, &mut p, [42.3, -53.9], [42.3, -51.2], UPPER); ride(&mut h, &mut p, [42.3, -53.9], [42.3, -51.2], DOWN);
        let mut p = [39.1f32, 43.6, DOWN]; ride(&mut h, &mut p, [39.1, 41.2], [39.1, 43.6], 0.0); ride(&mut h, &mut p, [39.1, 41.2], [39.1, 43.6], DOWN);
        let mut p = [41.9f32, 43.6, 0.0]; ride(&mut h, &mut p, [41.9, 41.2], [41.9, 43.6], DOWN); let mut p = [46.9f32, -1.9, 0.0]; ride(&mut h, &mut p, [49.4, -1.9], [46.9, -1.9], UP); ride(&mut h, &mut p, [49.4, -1.9], [46.9, -1.9], 0.0);
    }
}
/// which part of the terminal a place is in: 0 the check-in hall with its gallery and the way up, 1 arrivals with the corridor off the aircraft, 2 from passport control to the aircraft
#[wasm_bindgen]
pub fn place_at(x: f32, y: f32, z: f32) -> u8 { let link = x > LINK[0] && y > LINK[1] - 0.2; if link { 0 } else if y < -55.3 || crate::busway::in_lounge(x, y, z) { 2 } else if z < -0.9 { 1 } else if z > 4.0 || y > -0.05 || ((x < -33.1 || x > 24.1) && y > -8.2) { 0 } else { 2 } }
/// the openings one part is seen through from another: from, to, x, y, z from and to
const SEEN: [(u8, u8, [f32; 6]); 7] = [(0, 2, [-33.0, -0.8, 0.0, 24.0, 0.5, 3.5]), (2, 0, [-33.0, -0.8, 0.0, 24.0, 0.5, 3.5]), (0, 1, [37.1, 40.0, DOWN, 37.7, 52.4, -0.4]), (1, 0, [37.1, 40.0, DOWN, 37.7, 52.4, -0.4]), (1, 2, [-188.0, -56.0, -3.1, 188.0, -54.6, -0.5]), (2, 1, [-188.0, -55.4, DOWN, 188.0, -54.9, 0.0]), (2, 2, [0.0; 6])];
/// whether an eye there could see what stands on the apron in the oblong from (x0, y0) to (x1, y1). From the check-in hall only through the opening to passport control, and past the ends of the wall
/// behind the shops; from its gallery and from baggage claim and what lies beyond it, not at all. tools/airport/hallapron.mjs holds the pictures with and without against each other
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn apron_seen(x: f32, y: f32, z: f32, x0: f32, y0: f32, x1: f32, y1: f32) -> bool {
    match place_at(x, y, z) { 1 => y < -13.0, 0 if y > 0.5 => { // (where the lines from the eye to its four corners cross a wall)
            let at = |w: f32| [(x0, y0), (x1, y0), (x0, y1), (x1, y1)].iter().map(|q| x + (q.0 - x) * (y - w) / (y - q.1)).fold((f32::MAX, f32::MIN), |a, v| (a.0.min(v), a.1.max(v))); let (gate, shops) = (at(-0.1), at(-44.6)); gate.1 > -33.2 && gate.0 < 24.2 && !(shops.0 > -25.3 && shops.1 < 25.3) }
        0 => z < 3.0, _ => y < -1.0 }
}
/// which parts are to be drawn for an eye at a place (a bit each): its own, and those an opening to which is in its view (`m`: the picture's matrix times the eye's, the world's axes)
#[wasm_bindgen]
pub fn seen(x: f32, y: f32, z: f32, m: &[f32]) -> u8 {
    let inside = |b: &[f32; 6]| { let mut out = [0u8; 6]; for i in 0..8 { let p = [b[if i & 1 > 0 { 3 } else { 0 }], b[if i & 2 > 0 { 5 } else { 2 }], -b[if i & 4 > 0 { 4 } else { 1 }]]; let c = [0, 1, 3].map(|k| m[k] * p[0] + m[k + 4] * p[1] + m[k + 8] * p[2] + m[k + 12]); for (k, v) in [(0, c[0] + c[2]), (1, c[2] - c[0]), (2, c[1] + c[2]), (3, c[2] - c[1]), (4, c[2])] { if v < 0.0 { out[k] += 1; } } } out.iter().all(|&n| n < 8) };
    let mut on = 1u8 << place_at(x, y, z); let mut at = on; for _ in 0..2 { let mut next = 0; for (a, b, r) in &SEEN { if at >> a & 1 == 0 || on >> b & 1 == 1 { continue; } if (*a, *b) == (2, 1) && y > -54.8 { continue; } if inside(r) { next |= 1 << b; } } on |= next; at = next; if next == 0 { break; } } on
}
/// a plant that grew in open ground, drawn in at its foot until it stands within `mouth` m of its middle and so comes out of a pot by its mouth; it spreads as it did from 0.6 m up.
/// `pos`: x, y, z and one more each, 1/1024 m, y up
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn gather(pos: &[i16], mouth: f32) -> Vec<i16> {
    let foot: Vec<&[i16]> = pos.chunks_exact(4).filter(|p| (p[1] as f32) < 0.12 * 1024.0).collect(); if foot.is_empty() { return pos.to_vec(); } let mid = [0, 2].map(|k| { let v = foot.iter().map(|p| p[k] as f32); (v.clone().fold(f32::MAX, f32::min) + v.fold(f32::MIN, f32::max)) / 2.0 });
    let wide = foot.iter().map(|p| (p[0] as f32 - mid[0]).hypot(p[2] as f32 - mid[1])).fold(1.0, f32::max); let k = (mouth * 1024.0 / wide).min(1.0);
    pos.chunks_exact(4).flat_map(|p| { let t = ((p[1] as f32 / 1024.0 - 0.10) / 0.50).clamp(0.0, 1.0); let t = t * t * (3.0 - 2.0 * t); let g = k + (1.0 - k) * t; let f = |v: i16, m: f32| (((v as f32 - m) * g + m * t) as i32).clamp(-32768, 32767) as i16; [f(p[0], mid[0]), p[1], f(p[2], mid[1]), p[3]] }).collect()
}
