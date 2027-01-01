//! What moves in the terminal: escalators' steps, sliding and swinging doors, the baggage belts' plates and what rides on them. Everything's place comes from the time, so nothing is kept
//! but the time and how far each door is open; the places are written into the parts' own matrices and only the parts near enough to be seen moving are.
use crate::hall::*;
use accra_rooms::{finish::*, shape::*, P};
use wasm_bindgen::prelude::*;

/// an escalator: its foot (the middle of the comb), its frame (local y the way up), how high it goes, whether it goes up
pub struct Esc { pub s: Spot, rise: f32, up: bool, first: usize, n: usize }
/// a door of two leaves: its middle, each leaf's width, its part; `swings` or slides; how far open
pub struct Door { pub s: Spot, w: f32, swings: bool, /** one leaf, hinged at its left as one faces it */ one: bool, pub(crate) part: usize, first: usize, pub open: f32, near: f32 }
/// a baggage belt: an oblong with round corners the plates go round; `bags`: which part each is, where along, how it lies
pub struct Belt { pub c: P, a: f32, b: f32, r: f32, runs: bool, plate: usize, n: usize, bags: Vec<(usize, usize, f32, f32, f32)> }
#[derive(Default)]
pub struct Moves { pub escs: Vec<Esc>, pub doors: Vec<Door>, pub belts: Vec<Belt>, t: f32, step: usize }
const TAN: f32 = 0.577_35; const FLAT: f32 = 1.0; const EASE: f32 = 0.8; const GOING: f32 = 0.4;
/// how high an escalator's tread is, so far along the plan
fn climb(u: f32, rise: f32) -> f32 { let f = |v: f32| if v <= 0.0 { 0.0 } else if v < EASE { TAN * v * v / (2.0 * EASE) } else { TAN * (v - EASE / 2.0) }; f(u - FLAT) - f(u - FLAT - rise / TAN) }
pub fn length(rise: f32) -> f32 { rise / TAN + EASE + 2.0 * FLAT }
/// a frame of three axes (map) at a place, as a matrix
pub fn frame(p: P, x: P, y: P, z: P) -> [f32; 16] { [x[0], x[2], -x[1], 0.0, z[0], z[2], -z[1], 0.0, -y[0], -y[2], y[1], 0.0, p[0], p[2], -p[1], 1.0] }
/// the racetrack: a place `t` metres round it and the way along
fn round(b: &Belt, t: f32) -> ([f32; 2], [f32; 2]) {
    let (sx, sy) = (2.0 * (b.a - b.r), 2.0 * (b.b - b.r)); let q = b.r * std::f32::consts::FRAC_PI_2; let mut t = t.rem_euclid(2.0 * (sx + sy) + 4.0 * q); let (cx, cy) = (b.a - b.r, b.b - b.r);
    for (len, corner) in [(sy, [cx, cy]), (sx, [-cx, cy]), (sy, [-cx, -cy]), (sx, [cx, -cy])].iter().enumerate().map(|(k, v)| (v.0, (k, v.1))) { let (k, c) = corner; let d = [[0.0, 1.0], [-1.0, 0.0], [0.0, -1.0], [1.0, 0.0]][k]; let o = [d[1], -d[0]];
        if t < len { return ([c[0] + o[0] * b.r - d[0] * (len - t), c[1] + o[1] * b.r - d[1] * (len - t)], d); } t -= len;
        if t < q { let a = t / b.r; let (s, e) = a.sin_cos(); return ([c[0] + (o[0] * e + d[0] * s) * b.r, c[1] + (o[1] * e + d[1] * s) * b.r], [d[0] * e - o[0] * s, d[1] * e - o[1] * s]); } t -= q; }
    ([b.a, 0.0], [0.0, 1.0])
}
fn around(b: &Belt) -> f32 { 4.0 * (b.a + b.b - 2.0 * b.r) + std::f32::consts::TAU * b.r }
/// Kobina's baggage belt (tools/airport/beltsplit.py): its bend's radius, how high its plates lie, how far apart they go, and how far its bend reaches past the turn at either end
const BEND: f32 = 1.3235; const PLATE: f32 = 0.644; const PITCH: f32 = 0.185; const ENDS: [f32; 2] = [0.5665, 0.7865];
/// its own section, across (out is +) and up: the inner side, the outer one, the bed under the plates
const SECTION: [&[[f32; 2]]; 3] = [&[[-0.4235, 0.1035], [-0.4225, 0.1010], [-0.3720, 0.1000], [-0.3695, 0.1010], [-0.3685, 0.6530], [-0.3728, 0.6595], [-0.4165, 0.6600], [-0.4230, 0.6557]],
    &[[0.4315, 0.6530], [0.4272, 0.6595], [0.3835, 0.6600], [0.3770, 0.6557], [0.3765, 0.1035], [0.3775, 0.1010], [0.4280, 0.1000], [0.4305, 0.1010]],
    &[[-0.3650, 0.5745], [0.3730, 0.5745], [0.3750, 0.5765], [0.3750, 0.5845], [0.3730, 0.5865], [-0.3650, 0.5865], [-0.3670, 0.5845], [-0.3670, 0.5765]]];

impl Build {
    pub fn index(&self, name: &str) -> usize { self.h.parts.iter().position(|p| p.name == name).expect("a part before its places") }
    /// its steps, its glass and handrails, what it stands in, and where it carries one
    pub fn escalator(&mut self, s: Spot, rise: f32, up: bool) {
        let l = length(rise); let k = if self.level > 1 { 28 } else { 18 }; let at = |i: usize| i as f32 / k as f32 * l;
        for e in [-1.0f32, 1.0] { let m = &mut self.h.solid; for i in 0..k { let (u, v) = (at(i), at(i + 1)); let (a, b) = (climb(u, rise), climb(v, rise)); let mut q = |x0: f32, z0: f32, x1: f32, z1: f32, c: C, f: u8| { let g = [s.at(x0 * e, u, a + z0), s.at(x1 * e, u, a + z1), s.at(x1 * e, v, b + z1), s.at(x0 * e, v, b + z0)]; if e < 0.0 { m.quad([g[0], g[1], g[2], g[3]], c, f); } else { m.quad([g[3], g[2], g[1], g[0]], c, f); } };
                q(0.515, 0.14, 0.515, -0.3, STEEL, SATIN); q(0.60, 0.17, 0.515, 0.14, STEEL, ANODISED); q(0.80, 0.17, 0.60, 0.17, STEEL, ANODISED); q(0.80, -0.85, 0.80, 0.17, [206, 210, 212], SATIN); if e > 0.0 { m.quad([s.at(0.8, u, a - 0.85), s.at(-0.8, u, a - 0.85), s.at(-0.8, v, b - 0.85), s.at(0.8, v, b - 0.85)], [150, 154, 158], SATIN); }
                let x = 0.68 * e; self.h.glass.quad([s.at(x, u, a + 0.17), s.at(x, v, b + 0.17), s.at(x, v, b + 0.88), s.at(x, u, a + 0.88)], GLASS, 0); }
            // the rubber handrail, down round both its ends
            let mut path: Vec<P> = vec![]; let x = 0.68 * e; for a in 0..=9 { let t = -1.4 + a as f32 / 9.0 * 2.97; path.push(s.at(x, -0.32 - t.cos() * 0.36, 0.57 + t.sin() * 0.36)); } for i in 1..k { path.push(s.at(x, at(i), climb(at(i), rise) + 0.93)); } for a in 0..=9 { let t = 1.57 - a as f32 / 9.0 * 2.97; path.push(s.at(x, l + 0.32 + t.cos() * 0.36, rise + 0.57 + t.sin() * 0.36)); }
            // (it turns through straight up, where `tube` loses its way: here one side of every ring is the way across)
            let (n, c) = (path.len(), if self.level > 0 { 8 } else { 5 }); let w = [s.d[0], s.d[1], 0.0]; let rings: Vec<Vec<P>> = (0..n).map(|i| { let (p, q) = (path[i.max(1) - 1], path[(i + 1).min(n - 1)]); let t = accra_rooms::unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]]); let v = accra_rooms::cross(t, w); (0..c).map(|j| { let (sn, cs) = (j as f32 / c as f32 * std::f32::consts::TAU).sin_cos(); [0, 1, 2].map(|k| path[i][k] + (w[k] * cs * 1.25 - v[k] * sn * 0.8) * 0.036) }).collect() }).collect();
            skin(m, &rings, [22, 22, 24], SATIN);
            for (y, z) in [(-0.3, 0.0), (l + 0.3, rise)] { s.boxed(m, 0.7 * e, y, z, 0.2, 0.62, 0.17, STEEL, ANODISED); self.h.glass.quad([s.at(x, y - 0.3, z + 0.17), s.at(x, y + 0.3, z + 0.17), s.at(x, y + 0.3, z + 0.88), s.at(x, y - 0.3, z + 0.88)], GLASS, 0); }
            for i in 0..k { let (u, v) = (at(i), at(i + 1)); let (a, b) = (climb(u, rise), climb(v, rise)); let q = Spot { o: [s.o[0], s.o[1], s.o[2] + a - 0.8], d: s.d }; self.block(q, 0.7 * e, (u + v) / 2.0, 0.2, v - u, b - a + 1.75); }
        }
        for i in 0..k { let (u, v) = (at(i), at(i + 1)); let a = climb(u, rise); if a > 0.3 { let q = Spot { o: [s.o[0], s.o[1], s.o[2] + a - 0.9], d: s.d }; self.block(q, 0.0, (u + v) / 2.0, 1.5, v - u, 0.9); } }
        // the combs at both ends, and the plates before them; under the steps it is dark
        let m = &mut self.h.solid; for i in 0..k { let (u, v) = (at(i), at(i + 1)); let (a, b) = (climb(u, rise), climb(v, rise)); m.quad([s.at(-0.52, u, a - 0.27), s.at(0.52, u, a - 0.27), s.at(0.52, v, b - 0.27), s.at(-0.52, v, b - 0.27)], [18, 18, 20], SATIN); } for (y, z, e) in [(0.02f32, 0.0f32, 1.0f32), (l - 0.02, rise, -1.0)] { let g = [s.at(e * 0.52, y, z - 0.3), s.at(-e * 0.52, y, z - 0.3), s.at(-e * 0.52, y, z), s.at(e * 0.52, y, z)]; m.quad(g, [40, 41, 44], SATIN); } for (y, z, e) in [(0.0f32, 0.0, -1.0f32), (l, rise, 1.0)] { s.boxed(m, 0.0, y + e * 0.02, z, 1.03, 0.10, 0.008, [226, 178, 30], SATIN); s.boxed(m, 0.0, y + e * 0.52, z, 1.6, 0.92, 0.006, [150, 154, 158], RIBS); }
        let put = |b: &mut Build, y0: f32, y1: f32, z0: f32, z1: f32, v: f32| { let (p, q) = (s.at(-0.55, y0, 0.0), s.at(0.55, y1, 0.0)); let way = [-s.d[1], s.d[0]]; let along = (way[0].abs() < 0.5) as u8; let back = way[along as usize] < 0.0; let z = s.o[2]; b.h.walk.floors.push(crate::walk::Floor { r: [p[0].min(q[0]), p[1].min(q[1]), p[0].max(q[0]), p[1].max(q[1])], z0: z + if back { z1 } else { z0 }, z1: z + if back { z0 } else { z1 }, along, goes: [way[0] * v, way[1] * v] }); };
        let v = if up { 0.5 } else { -0.5 }; let (p, q) = (FLAT + EASE / 2.0, l - FLAT - EASE / 2.0); put(self, 0.0, p, 0.0, 0.0, v); put(self, p, q, 0.0, rise, v); put(self, q, l, rise, rise, v);
        let i = self.index("step"); let n = (l / GOING) as usize + 2; let first = self.h.parts[i].at.len() / 16; self.h.parts[i].at.extend(vec![0.0; n * 16]); self.h.moves.escs.push(Esc { s, rise, up, first, n });
    }
    /// a flight between two floors: treads with a dark nosing, a landing half way, a balustrade of pierced steel with a timber rail
    pub fn stairs(&mut self, s: Spot, w: f32, rise: f32, long: f32) {
        let n = (rise / 0.168).round() as usize; let h = rise / n as f32; let rest = 1.3; let g = (long - rest) / (n - 1) as f32; let half = n / 2; let y = |i: usize| i as f32 * g + if i >= half { rest - g } else { 0.0 };
        let m = &mut self.h.solid; for i in 0..n { let d = if i + 1 == half { rest } else { g } + 0.02; let (y0, z) = (y(i), (i + 1) as f32 * h); { let (d, z) = if i + 1 < n { (d, z) } else { (g, z - 0.001) }; m.quad([s.at(-w / 2.0, y0, z), s.at(w / 2.0, y0, z), s.at(w / 2.0, y0 + d, z), s.at(-w / 2.0, y0 + d, z)], [176, 172, 164], CONCRETE); } m.quad([s.at(-w / 2.0, y0, z - h), s.at(w / 2.0, y0, z - h), s.at(w / 2.0, y0, z), s.at(-w / 2.0, y0, z)], [196, 192, 184], SATIN); if i + 1 < n { s.boxed(m, 0.0, y0 + 0.035, z, w - 0.1, 0.05, 0.004, BLACK, CARPET); } }
        let z = |u: f32| { let a = (half - 1) as f32 * g; if u < a { u / g * h + h } else if u < a + rest { half as f32 * h } else { half as f32 * h + (u - a - rest) / g * h + h } }; let a = (half - 1) as f32 * g; let legs = [(0.0, a), (a, a + rest), (a + rest, long)];
        for e in [-1.0f32, 1.0] { let x = e * (w / 2.0 + 0.05); for &(u, v) in &legs { let (p, q) = (z(u + 0.001) - h * 0.5, z(v - 0.001) - h * 0.5); let m = &mut self.h.solid;
                for (o, f) in [(0.02f32, 1.0f32), (-0.02, -1.0)] { let g = [s.at(x + o, u, p + 0.12), s.at(x + o, v, q + 0.12), s.at(x + o, v, q + 0.95), s.at(x + o, u, p + 0.95)]; m.quad(if f > 0.0 { g } else { [g[3], g[2], g[1], g[0]] }, [30, 34, 44], PIERCED); let g = [s.at(x + o * 1.6, u, p - 0.42), s.at(x + o * 1.6, v, q - 0.42), s.at(x + o * 1.6, v, q + 0.14), s.at(x + o * 1.6, u, p + 0.14)]; m.quad(if f > 0.0 { g } else { [g[3], g[2], g[1], g[0]] }, [36, 40, 50], SATIN); } { let d = 0.032; m.quad([s.at(x - d, v, q - 0.42), s.at(x + d, v, q - 0.42), s.at(x + d, u, p - 0.42), s.at(x - d, u, p - 0.42)], [36, 40, 50], SATIN); }
                rod(m, s.at(x, u, p + 0.96), s.at(x, v, q + 0.96), 0.03, 8, [36, 40, 50], SATIN); rod(m, s.at(x - e * 0.09, u, p + 0.90), s.at(x - e * 0.09, v, q + 0.90), 0.026, 8, [150, 104, 60], WOOD); let c = (((v - u) / 1.3).ceil()) as i32; for i in 0..=c { let t = i as f32 / c as f32; let (y, z) = (u + (v - u) * t, p + (q - p) * t); rod(m, s.at(x, y, z - 0.3), s.at(x, y, z + 0.96), 0.022, 6, [36, 40, 50], SATIN); } } }
        // (what it stands on, closed underneath)
        { let (v, z0) = (a + rest, half as f32 * h - h - 0.161); let m = &mut self.h.solid; m.quad([s.at(w / 2.0, v, z0), s.at(-w / 2.0, v, z0), s.at(-w / 2.0, v, z0 + h + 0.002), s.at(w / 2.0, v, z0 + h + 0.002)].map(|p| p), PLASTER, PAINT); }
        for &(u, v) in &legs { let (p, q) = (z(u + 0.001) - h - 0.16, z(v - 0.001) - h - 0.16); let m = &mut self.h.solid; m.quad([s.at(w / 2.0, u, p), s.at(-w / 2.0, u, p), s.at(-w / 2.0, v, q), s.at(w / 2.0, v, q)], PLASTER, PAINT);
            let c = 6; for i in 0..c { let (y0, y1) = (u + (v - u) * i as f32 / c as f32, u + (v - u) * (i + 1) as f32 / c as f32); let (a, b) = (z(y0 + 0.001) - h, z(y1 - 0.001) - h); for e in [-1.0f32, 1.0] { let f = Spot { o: [s.o[0], s.o[1], s.o[2] + a - 0.2], d: s.d }; self.block(f, e * (w / 2.0 + 0.05), (y0 + y1) / 2.0, 0.08, y1 - y0, b - a + 1.2); } if a > 0.35 { let f = Spot { o: [s.o[0], s.o[1], s.o[2] + a - 0.3], d: s.d }; self.block(f, 0.0, (y0 + y1) / 2.0, w, y1 - y0, 0.3); } } }
        let way = [-s.d[1], s.d[0]]; let along = (way[0].abs() < 0.5) as u8; let back = way[along as usize] < 0.0; for (u, v, p, q) in [(0.0, a, 0.0, half as f32 * h), (a, a + rest, half as f32 * h, half as f32 * h), (a + rest, long, half as f32 * h, rise)] { let (c, d) = (s.at(-w / 2.0, u, 0.0), s.at(w / 2.0, v, 0.0)); let r = [c[0].min(d[0]), c[1].min(d[1]), c[0].max(d[0]), c[1].max(d[1])]; let o = s.o[2]; if back { self.stand(r, o + q, o + p, along); } else { self.stand(r, o + p, o + q, along); } }
    }
    /// two leaves that part before whoever comes: sliding glass, or a pair on hinges
    pub fn door(&mut self, s: Spot, part: &str, w: f32, swings: bool) { let p = self.index(part); let first = self.h.parts[p].at.len() / 16; self.h.parts[p].at.extend(vec![0.0; 32]); self.h.moves.doors.push(Door { s, w, swings, one: false, part: p, first, open: 0.0, near: if swings { 1.7 } else { 3.2 } }); }
    /// one leaf on hinges, `w` wide, that gives inwards before whoever comes within `near`
    pub fn hinged(&mut self, s: Spot, part: &str, w: f32, near: f32) { let p = self.index(part); let first = self.h.parts[p].at.len() / 16; self.h.parts[p].at.extend(vec![0.0; 16]); self.h.moves.doors.push(Door { s, w, swings: true, one: true, part: p, first, open: 0.0, near }); }
    /// the steel a pair of swinging doors hangs in: it fills what is between the leaves and the opening (how wide to one side, how high)
    pub fn jambs(&mut self, s: Spot, half: f32, head: f32) { let m = &mut self.h.solid; let c: C = [120, 124, 127]; for e in [-1.0f32, 1.0] { s.boxed(m, e * (half + 0.953) / 2.0, 0.0, 0.0, half - 0.953, 0.16, head, c, SATIN); } s.boxed(m, 0.0, 0.0, 2.254, 1.906, 0.16, head - 2.254, c, SATIN); }
    /// a baggage belt round an island: Kobina's bend at the four corners, its section drawn out between them, its plates going round, its feet, and the bags
    pub fn carousel(&mut self, c: P, a: f32, b: f32, runs: bool, kinds: &[&str]) {
        let r = BEND; let mut belt = Belt { c, a, b, r, runs, plate: 0, n: 0, bags: vec![] }; let l = around(&belt); let n = (l / PITCH).round() as usize; let i = self.index(["plate 1", "plate 2", "plate 3", "plate 4"][self.h.moves.belts.len()]); belt.plate = i; belt.n = n; // (each belt its own: one that is out of sight is not drawn, one that stands is not sent again)
        self.h.parts[i].at.extend(vec![0.0; n * 16]);
        let v = if runs { 0.45 } else { 0.0 };
        for k in 0..4 { let d = [[1.0f32, 0.0f32], [0.0, 1.0], [-1.0, 0.0], [0.0, -1.0]][k]; let (ca, cb) = (a - r, b - r); let o = [[ca, cb], [-ca, cb], [-ca, -cb], [ca, -cb]][k]; let turn = Spot { o: [c[0] + o[0], c[1] + o[1], c[2]], d };
            // (its bend stands in the first corner as it came: one leg down the side, the other along the head)
            self.put("bend", turn, 0.0, 0.0, 0.0); for p in [[1.4808f32, 0.8898f32], [0.0324, 0.927], [0.8897, 1.4808], [0.9269, 0.0324]] { self.put("foot", turn, p[0], p[1], 0.0); }
            for j in 0..5 { let t = (j as f32 + 0.5) / 5.0 * std::f32::consts::FRAC_PI_2; let p = turn.at(t.cos() * r, t.sin() * r, 0.0); self.block(Spot { o: [p[0], p[1], c[2]], d: [1.0, 0.0] }, 0.0, 0.0, 0.72, 0.72, PLATE); self.h.walk.floors.push(crate::walk::Floor { r: [p[0] - 0.4, p[1] - 0.4, p[0] + 0.4, p[1] + 0.4], z0: c[2] + PLATE, z1: c[2] + PLATE, along: 0, goes: [0.0; 2] }); }
            // the straight that comes up to this corner, in its own frame: out across, the way along
            let long = 2.0 * if k % 2 == 0 { cb } else { ca }; let (y0, y1) = (ENDS[0], long - ENDS[1]); let s = Spot { o: turn.at(r, -long, 0.0), d };
            for (q, f) in SECTION.iter().enumerate() { for e in 0..f.len() { let (u, w) = (f[e], f[(e + 1) % f.len()]); let (col, fin): (C, u8) = if q == 2 { ([24, 24, 26], SATIN) } else { ([134, 138, 144], BRUSHED) }; if q == 2 && (u[1] + w[1]) / 2.0 < 0.576 { continue; } self.h.solid.quad([s.at(u[0], y0, u[1]), s.at(u[0], y1, u[1]), s.at(w[0], y1, w[1]), s.at(w[0], y0, w[1])], col, fin); } }
            let legs = ((y1 - y0) / 1.6).round().max(1.0) as i32; for j in 0..legs { let y = y0 + (j as f32 + 0.5) * (y1 - y0) / legs as f32; for x in [-0.396, 0.404] { self.put("foot", s, x, y, 0.0); } let p = s.at(0.4315, y, 0.155); self.put("bolt", Spot { o: p, d }, 0.0, 0.0, 0.0); let p = s.at(-0.4235, y, 0.155); self.put("bolt", Spot { o: p, d: [-d[0], -d[1]] }, 0.0, 0.0, 0.0); }
            self.block(s, 0.0, long / 2.0, 0.86, long, PLATE); let (p, q) = (s.at(-0.42, 0.0, 0.0), s.at(0.42, long, 0.0)); self.h.walk.floors.push(crate::walk::Floor { r: [p[0].min(q[0]), p[1].min(q[1]), p[0].max(q[0]), p[1].max(q[1])], z0: c[2] + PLATE, z1: c[2] + PLATE, along: 0, goes: [-d[1] * v, d[0] * v] }); }
        let some = kinds.len(); for (j, kind) in kinds.iter().enumerate() { let p = self.index(kind); let at = self.h.parts[p].at.len() / 16; self.h.parts[p].at.extend(vec![0.0; 16]); let s = |q: i32| hash(j as i32 * 7 + q, (c[0] * 10.0) as i32); belt.bags.push((p, at, (j as f32 + 0.6 * s(1)) * l / some as f32, 0.06 * s(2) - 0.03, (s(3) - 0.5) * 0.24 + std::f32::consts::FRAC_PI_2 + if s(4) > 0.5 { std::f32::consts::PI } else { 0.0 })); }
        self.h.moves.belts.push(belt); let i = self.h.moves.belts.len() - 1; lay(&mut self.h, i);
    }
    pub fn settle(&mut self) { self.h.moves.step = self.h.parts.iter().position(|p| p.name == "step").unwrap_or(0); for i in 0..self.h.moves.escs.len() { ride(&mut self.h, i); } for i in 0..self.h.moves.doors.len() { swing(&mut self.h, i); } }
}
impl Moves { pub fn runs(&self, k: usize) -> bool { (!self.escs.is_empty() && k == self.step) || self.belts.iter().any(|b| b.plate == k || b.bags.iter().any(|g| g.0 == k)) } }
fn ride(h: &mut Hall, i: usize) { let (t, part) = (h.moves.t, h.moves.step); let e = &h.moves.escs[i]; let l = length(e.rise); let o = (t * 0.5 * if e.up { 1.0 } else { -1.0 }).rem_euclid(GOING);
    for k in 0..e.n { let g = o + (k as f32 - 1.0) * GOING; let u = g.min(l - 0.21).max(0.21); let m = place(e.s, 0.0, u, climb(u, e.rise) - if u == g { 0.0 } else { 0.006 }); let q = (e.first + k) * 16; h.parts[part].at[q..q + 16].copy_from_slice(&m); } }
fn swing(h: &mut Hall, i: usize) { let d = &h.moves.doors[i];
    if d.one { let (s, c) = (d.open * 1.48).sin_cos(); let m = place(Spot { o: d.s.at(-d.w / 2.0, 0.0, 0.0), d: [d.s.d[0] * c + d.s.d[1] * s, d.s.d[1] * c - d.s.d[0] * s] }, 0.0, 0.0, 0.0); let q = d.first * 16; h.parts[d.part].at[q..q + 16].copy_from_slice(&m); return; }
    for (k, e) in [-1.0f32, 1.0].iter().enumerate() { let m = if d.swings { let a = d.open * 1.45 * e; let (s, c) = a.sin_cos(); let hinge = d.s.at(e * d.w, 0.0, 0.0); let v = [d.s.d[0] * c + d.s.d[1] * s, d.s.d[1] * c - d.s.d[0] * s]; let q = Spot { o: hinge, d: v }; if e > &0.0 { place(Spot { o: q.o, d: [-v[0], -v[1]] }, d.w / 2.0, 0.0, 0.0) } else { place(q, d.w / 2.0, 0.0, 0.0) } } else { place(d.s, e * d.w * (0.5 + d.open * 0.94), 0.0, 0.0) }; let q = (d.first + k) * 16; h.parts[d.part].at[q..q + 16].copy_from_slice(&m); } }
fn lay(h: &mut Hall, i: usize) {
    let go = if h.moves.belts[i].runs { h.moves.t * 0.45 } else { 0.0 }; let b = &h.moves.belts[i]; let l = around(b); let pitch = l / b.n as f32; let part = b.plate; const UP: P = [0.0, 0.0, 1.0];
    let set = |t: f32| { let (p, d) = round(b, t); ([b.c[0] + p[0], b.c[1] + p[1], b.c[2]], [d[0], d[1], 0.0], [d[1], -d[0], 0.0]) };
    for k in 0..b.n { let (p, d, x) = set(go + k as f32 * pitch); let q = k * 16; h.parts[part].at[q..q + 16].copy_from_slice(&frame(p, x, d, UP)); }
    for &(part, at, t, off, turn) in &b.bags { let (p, d, x) = set(go + t); let (sn, cs) = turn.sin_cos(); let f = |k: usize| x[k] * cs + d[k] * sn; let g = |k: usize| d[k] * cs - x[k] * sn; let o = [p[0] + x[0] * off, p[1] + x[1] * off, p[2] + PLATE + 0.004]; h.parts[part].at[at * 16..at * 16 + 16].copy_from_slice(&frame(o, [f(0), f(1), 0.0], [g(0), g(1), 0.0], UP)); }
}
#[wasm_bindgen]
impl Hall {
    /// `dt` seconds later, the eye at a place and others' feet at `who` (x, y, z each): which parts have moved, a bit each (0 to 31), the fourth whether a door did
    pub fn tick(&mut self, dt: f32, x: f32, y: f32, z: f32, who: &[f32]) -> Vec<u32> {
        self.moves.t += dt; let mut o = [0u32; 4]; let mut mark = |k: usize| o[k / 32] |= 1 << (k % 32); let far = |p: P| (p[0] - x).hypot(p[1] - y) + (p[2] - z).abs() * 2.0;
        for i in 0..self.moves.escs.len() { if far(self.moves.escs[i].s.o) < 48.0 { ride(self, i); mark(self.moves.step); } }
        for i in 0..self.moves.belts.len() { if self.moves.belts[i].runs && far(self.moves.belts[i].c) < 55.0 { lay(self, i); mark(self.moves.belts[i].plate); for b in &self.moves.belts[i].bags { mark(b.0); } } }
        let mut doors = false; for i in 0..self.moves.doors.len() { let d = &self.moves.doors[i]; let c = d.s.o; let comes = |p: &[f32]| (p[0] - c[0]).hypot(p[1] - c[1]) < d.near && (p[2] - c[2]).abs() < 1.5; let to = (comes(&[x, y, z]) || who.chunks_exact(3).any(comes)) as u8 as f32; if (to - d.open).abs() < 1e-4 { continue; } let v = dt / 0.9; let open = d.open + (to - d.open).clamp(-v, v); let part = d.part; self.moves.doors[i].open = open; swing(self, i); mark(part); doors = true; }
        o[3] = doors as u32; o.to_vec()
    }
    /// a part's places where they lie in this module's memory: address and how many numbers
    pub fn place_at(&self, k: usize) -> *const f32 { self.parts[k].at.as_ptr() }
    pub fn place_long(&self, k: usize) -> usize { self.parts[k].at.len() }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn an_escalator_comes_to_its_floor() { for r in [4.6, 5.05] { assert!((climb(length(r), r) - r).abs() < 1e-3); assert_eq!(climb(0.0, r), 0.0); } }
    #[test]
    fn a_belt_closes() { let b = Belt { c: [0.0; 3], a: 3.6, b: 12.5, r: 1.55, runs: true, plate: 0, n: 0, bags: vec![] }; let l = around(&b); let mut last = round(&b, 0.0).0; for i in 1..=2000 { let p = round(&b, i as f32 / 2000.0 * l).0; let d = (p[0] - last[0]).hypot(p[1] - last[1]); assert!((d - l / 2000.0).abs() < 2e-3, "{i} {d}"); last = p; } }
}
