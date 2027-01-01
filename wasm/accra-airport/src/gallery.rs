//! The gallery over passport control: a broad walk behind the hall's windows, shops and food counters across from the glass, tables, and the stairs and escalators up to it from the hall. Then what
//! the hall looks out on (the kerb under its canopy), the room the cameras are watched from, and the cameras. (From the walk through it: docs/worklog/airport-session.md.)
use crate::hall::*;
use crate::moves::length;
use accra_rooms::{finish::*, shape::*, Mesh};

/// the gallery's floor, its ceiling, how far back its walk goes and its shops
pub const UP: f32 = 5.05; const CEIL: f32 = 8.3; const WALK: f32 = -8.5; const BACK: f32 = -16.0;
/// the stairs' opening in the wall, and the hole over them
pub const STAIR0: f32 = 36.0; pub const STAIR1: f32 = 47.0; const HOLE: [f32; 4] = [40.2, -12.95, 51.35, -7.1];
/// a wall of a frame that faces its +y
/// walls of one sheet that are seen from behind too (found by holes.rs): the wall to the passports, the bridge over the escalators and all round them, the way down at the kerb, the watch room's door, the heads over the
/// staff windows, the pier's wall ends, the gates' jambs, the lounge's ends
const BACKS: [[f32; 6]; 19] = [[34.0, 36.0, -1.0, 46.0, 60.0, -0.05], [-49.8, -13.1, 0.0, -49.6, -0.8, 8.5], [-39.0, -13.1, 0.0, -38.8, -0.8, 8.5], [35.2, -13.1, 0.0, 35.4, -0.3, 8.5], [24.4, -13.1, 0.0, 24.6, 0.1, 8.5], [-38.0, -0.25, 0.0, 35.2, -0.15, 3.6],
    [-56.0, -0.05, -0.1, 56.3, 0.05, 13.0], [40.0, -13.0, 0.02, 53.0, -7.0, 6.2], [40.0, -7.0, 3.4, 54.2, -3.4, 5.1], [35.0, 43.0, -5.0, 53.0, 54.0, 1.2], [55.7, 4.0, -0.1, 58.3, 35.0, 2.9], [-56.3, 4.0, -0.1, -55.6, 35.0, 2.9], [-50.0, -0.8, 0.0, -38.0, -0.05, 3.6], [35.2, -0.3, 0.0, 35.4, 0.0, 3.6],
    [-35.1, -39.1, 0.0, -34.9, 0.1, 6.2], [32.9, -39.1, 0.0, 33.1, 0.1, 6.2], [-188.0, -55.06, 0.02, 188.0, -53.4, 2.6], [-25.6, -58.0, 0.0, -25.4, -38.0, 6.2], [25.4, -58.0, 0.0, 25.6, -38.0, 6.2]];
pub(crate) fn wall(m: &mut Mesh, s: Spot, x0: f32, x1: f32, z0: f32, z1: f32, c: C, f: u8) { if x1 - x0 > 0.001 && z1 - z0 > 0.001 { m.quad([s.at(x1, 0.0, z0), s.at(x0, 0.0, z0), s.at(x0, 0.0, z1), s.at(x1, 0.0, z1)], c, f); } }
pub(crate) fn flat(m: &mut Mesh, r: [f32; 4], z: f32, c: C, f: u8) { m.quad([[r[0], r[1], z], [r[2], r[1], z], [r[2], r[3], z], [r[0], r[3], z]], c, f); }
pub(crate) fn over(m: &mut Mesh, r: [f32; 4], z: f32, c: C, f: u8) { m.quad([[r[0], r[3], z], [r[2], r[3], z], [r[2], r[1], z], [r[0], r[1], z]], c, f); }
/// an oblong with a hole in it, as four
pub(crate) fn around(r: [f32; 4], h: [f32; 4]) -> [[f32; 4]; 4] { [[r[0], r[1], h[0], r[3]], [h[2], r[1], r[2], r[3]], [h[0], r[1], h[2], h[1]], [h[0], h[3], h[2], r[3]]] }

impl Build {
    pub fn new(level: u8, area: [f32; 4]) -> Build { Build { level, h: Hall { solid: Mesh::default(), glass: Mesh::default(), roof: Mesh::default(), sky: Mesh::default(), parts: vec![], signs: vec![], lamps: vec![], walk: crate::walk::Walk { area, ..Default::default() }, moves: Default::default(), cams: vec![], screens: vec![], lifts: vec![], shops: vec![], shut: vec![], edits: Default::default() } } }
    pub fn done(mut self) -> Hall { crate::terminal::tidy(&mut self.h.solid); for b in BACKS { crate::terminal::backs(&mut self.h.solid, b); } crate::terminal::tidy(&mut self.h.glass); self.settle(); assert!(self.h.parts.len() < 96); self.h.walk.sort(); self.h }
    /// a round lamp let into a ceiling, lit or only drawn
    pub fn down(&mut self, x: f32, y: f32, z: f32, lit: bool) { let m = &mut self.h.solid; let n = 10; let q = ring([x, y, z - 0.004], 0.085, 0.085, n, 0.0, 0.0); let mut u = q.clone(); u.reverse(); cap(m, &u, [255, 246, 232], LAMP); let o = ring([x, y, z - 0.012], 0.115, 0.115, n, 0.0, 0.0); skin(m, &[o, q].into_iter().collect::<Vec<_>>(), WHITE, SATIN); if lit { self.lamp([x, y, z - 0.08], 2); } }
    /// a camera on a wall or a ceiling, looking the way its frame faces; the monitors show them in this order
    pub fn camera(&mut self, s: Spot, x: f32, y: f32, z: f32) { self.put("camera", s, x, y, z); let p = s.at(x, y + 0.3, z - 0.2); self.h.cams.extend([p[0], p[1], p[2], (-s.d[1]).atan2(s.d[0]).to_degrees(), -19.0]); }
    /// a sign that hangs from a ceiling, read from both sides
    pub fn hung(&mut self, s: Spot, x: f32, z: f32, w: f32, h: f32, id: u32, back: u32, ceil: f32) { let m = &mut self.h.solid; s.boxed(m, x, 0.0, z - h / 2.0 - 0.03, w + 0.08, 0.12, h + 0.06, BLACK, SATIN); for e in [-0.42, 0.42] { rod(m, s.at(x + e * w, 0.0, z + h / 2.0), s.at(x + e * w, 0.0, ceil), 0.012, 5, STEEL, SATIN); } self.sign(s, x, 0.065, z, w, h, id); let t = Spot { o: s.at(x, 0.0, 0.0), d: [-s.d[0], -s.d[1]] }; self.sign(Spot { o: [t.o[0], t.o[1], s.o[2]], d: t.d }, 0.0, 0.065, z, w, h, back); }
    /// a shop: white piers and a head over it, its name, its walls lined with what it sells. `kind`: 0 to 4 what is on its shelves (things.rs SHELVES), 5 food over a counter, 6 shut for the day
    /// room for a shop behind its front (at y 0 of `s`), and the walls it stands in. What it is, its front, its fittings and all it sells are the mall's own (src/mall/branch.ts): which
    /// of the mall's shops, `which` says (shops.json)
    pub fn shop(&mut self, s: Spot, w: f32, deep: f32, high: f32, which: u32) {
        self.h.shops.push([s.o[0], s.o[1], s.o[2], s.d[0], s.d[1], w, deep, high, which as f32]);
        self.block(s, 0.0, -deep - 0.2, w, 0.4, high); for e in [-1.0, 1.0] { self.block(s, e * w / 2.0, -deep / 2.0, 0.16, deep, high); }
    }

    pub fn gallery(&mut self) {
        let up = Spot { o: [0.0, 0.0, UP], d: [1.0, 0.0] }; let all = [X0, WALK, X1, -0.02]; let deep = [X0, BACK, 39.4, WALK];
        { let m = &mut self.h.solid; for r in around(all, [HOLE[0], WALK, HOLE[2], HOLE[3]]) { flat(m, r, UP, [204, 201, 195], FLAG); } flat(m, [X0, BACK, 39.4, WALK], UP, [204, 201, 195], FLAG); flat(m, [39.4, -13.0, HOLE[0], WALK], UP, [204, 201, 195], FLAG); flat(m, [HOLE[2], -13.0, X1, WALK], UP, [204, 201, 195], FLAG);
          over(m, [X0, -13.0, X1, -0.02], CEIL, [238, 238, 234], CEILING); let _ = deep;
          // (what holds it up, seen from under: the hole's edge)
          for (o, d, l) in [([(HOLE[0] + HOLE[2]) / 2.0, HOLE[3], 0.0], [-1.0, 0.0], HOLE[2] - HOLE[0]), ([HOLE[0], (HOLE[1] + HOLE[3]) / 2.0, 0.0], [0.0, -1.0], HOLE[3] - HOLE[1]), ([HOLE[2], (HOLE[1] + HOLE[3]) / 2.0, 0.0], [0.0, 1.0], HOLE[3] - HOLE[1])] { wall(m, Spot { o, d }, -l / 2.0, l / 2.0, 3.5, UP, PLASTER, PAINT); } }
        for r in around([X0, -13.0, X1, 0.0], HOLE) { self.stand(r, UP, UP, 0); } self.stand([X0, BACK - 1.0, 39.4, -13.0], UP, UP, 0); self.h.walk.blocks.push([39.4, BACK - 1.0, 40.2, -13.0, UP, UP + 3.2]); self.block(Spot { o: [(X0 + 39.4) / 2.0, BACK - 1.0, UP], d: [1.0, 0.0] }, 0.0, 0.0, 39.4 - X0, 1.9, 3.2);
        // the windows from inside: posts of grey steel, a white kerb on a grey foot, white boxed piers between the bays
        let mut edge = X0; let bays: Vec<(f32, f32)> = BEAMS.iter().map(|b| (b - 1.75, b + 1.75)).chain([(X1, X1)]).map(|(a, b)| { let r = (edge, a); edge = b; r }).collect();
        for &(a, b) in &bays { let w = b - a; if w < 1.0 { continue; } let c = (a + b) / 2.0; let m = &mut self.h.solid; up.boxed(m, c, -0.30, 0.0, w, 0.52, 0.09, [138, 140, 142], SATIN); up.boxed(m, c, -0.29, 0.09, w, 0.48, 0.25, [240, 240, 238], SATIN); let n = (w / 2.4).round() as i32; for i in 0..=n { up.boxed(m, a + w * i as f32 / n as f32, -0.16, 0.0, 0.15, 0.26, 3.25, [150, 151, 150], SATIN); } self.block(up, c, -0.2, w, 0.4, 3.0); }
        for (i, &x) in BEAMS.iter().enumerate() { let m = &mut self.h.solid; up.boxed(m, x, -0.35, 0.0, 3.5, 0.68, 3.25, [240, 240, 238], SATIN); up.boxed(m, x, -0.36, 0.0, 3.52, 0.70, 0.1, [138, 140, 142], SATIN); self.block(up, x, -0.35, 3.5, 0.7, 3.2); if i % 2 == 0 { let t = Spot { o: [x, -0.70, UP], d: [-1.0, 0.0] }; self.sign(t, 0.0, 0.01, 1.72, 2.4, 1.3, 40 + (i as u32 / 2) % 4); t.boxed(&mut self.h.solid, 0.0, 0.0, 1.03, 2.5, 0.016, 1.38, BLACK, SATIN); } }
        for (i, x) in [-50.6f32, -41.0, -34.6, -18.4, -12.2, 2.8, 9.0, 14.2, 22.4, 31.0].iter().enumerate() { self.put("pot", Spot { o: [*x, -1.0, UP], d: [(i as f32).cos(), (i as f32).sin()] }, 0.0, 0.0, 0.0); self.block(up, *x, -1.0, 0.6, 0.6, 1.2); }
        // its ends, and the wall behind the stairs
        for (x, d, y0) in [(X0, [0.0, -1.0], BACK), (X1, [0.0, 1.0], -13.0)] { let e = Spot { o: [x, y0 / 2.0, UP], d }; let m = &mut self.h.solid; wall(m, e, y0 / 2.0, -y0 / 2.0, 0.0, CEIL - UP, PLASTER, PAINT); self.block(e, 0.0, -0.1, -y0, 0.3, 3.2); }
        // ---- the shops: counters at the far end where the tables are, then shops, then the stairs
        let n = 12; let w = (39.4 - X0) / n as f32; for i in 0..n { let which = [24, 64, 28, 62, 3, 46, 11, 56, 48, 55, 60, 27][i]; self.shop(Spot { o: [X0 + (i as f32 + 0.5) * w, WALK, UP], d: [1.0, 0.0] }, w, -(BACK - WALK), CEIL - UP, which); }
        for i in 0..5 { for j in 0..2 { let (x, y) = (X0 + 4.0 + i as f32 * 5.6 + j as f32 * 2.4, WALK + 1.9 + j as f32 * 2.3); if (x - -39.6).abs() < 1.2 && j == 1 { continue; } let t = Spot { o: [x, y, UP], d: [1.0, 0.0] }; self.put("table", t, 0.0, 0.0, 0.0); self.block(t, 0.0, 0.0, 0.7, 0.7, 0.9); let k = 2 + (i * 3 + j * 5) % 3; for c in 0..k { let a = c as f32 / k as f32 * std::f32::consts::TAU + (i + j) as f32 * 0.7; let (s, q) = a.sin_cos(); let out = 0.66 + 0.12 * hash(i as i32 * 9 + c as i32, j as i32); let p = Spot { o: [x + q * out, y + s * out, UP], d: [-s, q].map(|v| -v) }; let p = Spot { o: p.o, d: [-p.d[0], -p.d[1]] }; self.put("chair", p, 0.0, 0.0, 0.0); self.block(Spot { o: p.o, d: [1.0, 0.0] }, 0.0, 0.0, 0.42, 0.42, 0.9); } } }
        // lights: rows of small round ones, a bright slot along the glass
        for i in 0..38 { let x = X0 + 1.6 + i as f32 * 2.96; for (j, y) in [-1.7f32, -4.2, -6.7].iter().enumerate() { self.down(x, *y, CEIL, (i + j) % 2 == 0); } } { let m = &mut self.h.solid; for r in 0..14 { let x = X0 + 4.0 + r as f32 * 7.96; over(m, [x - 3.2, -0.95, x + 3.2, -0.85], CEIL - 0.006, [250, 248, 240], LAMP); } }
        for (x, a, b) in [(-24.0f32, 203, 204), (8.0, 204, 203), (33.0, 204, 205)] { let s = Spot { o: [x, -4.2, UP], d: [0.0, 1.0] }; self.hung(s, 0.0, 2.72, 2.6, 0.38, a, b, CEIL - UP); }
        { let e = Spot { o: [39.42, (BACK - 1.0 + WALK) / 2.0, UP], d: [0.0, -1.0] }; let h = (WALK - BACK + 1.0) / 2.0; wall(&mut self.h.solid, e, -h, h, 0.0, CEIL - UP, PLASTER, PAINT); }
        self.stand([X0, -13.0, X1, 0.5], 0.0, 0.0, 0);
        // ---- the way up: through an opening in the hall's wall, two escalators and a stair
        { let m = &mut self.h.solid; let mid = (35.8 + X1) / 2.0; let half = (X1 - 35.8) / 2.0; over(m, [35.8, -7.0, X1, 0.0], 3.5, [238, 238, 234], CEILING); over(m, [35.8, -13.0, HOLE[0], -7.0], 3.5, [238, 238, 234], CEILING); over(m, [HOLE[2], -13.0, X1, -7.0], 3.5, [238, 238, 234], CEILING); let back = Spot { o: [mid, -13.0, 0.0], d: [1.0, 0.0] }; wall(m, back, -half, half, 0.0, CEIL, PLASTER, PAINT); facets(m, back, 0.4, 0.05, 1.3, 8.4, 5.6, (12, 8), 41);
          for (x, d) in [(35.8, [0.0, -1.0]), (X1, [0.0, 1.0])] { wall(m, Spot { o: [x, -6.5, 0.0], d }, -6.5, 6.5, 0.0, 3.5, PALE, PANEL); } }
        self.block(HERE, 35.7, -6.5, 0.3, 13.0, 4.0); self.block(HERE, X1 + 0.1, -6.5, 0.3, 13.0, 9.0); self.block(HERE, 46.0, -13.2, 20.0, 0.4, 9.0);
        let foot = |y: f32| Spot { o: [40.5, y, 0.0], d: [0.0, -1.0] }; let l = length(UP); self.escalator(foot(-12.0), UP, true); self.escalator(foot(-10.25), UP, false); self.stairs(foot(-8.25), 2.0, UP, l);
        for i in 0..4 { let x = 37.4 + i as f32 * 5.4; self.down(x, -3.4, 3.5, true); } for x in [38.5, 53.6] { self.down(x, -9.8, 3.5, true); } for i in 0..5 { self.down(41.6 + i as f32 * 2.2, -11.1, CEIL, true); self.down(41.6 + i as f32 * 2.2, -8.6, CEIL, i % 2 == 0); }
        // the balustrade round the hole
        self.rail([HOLE[0], HOLE[3], UP], [HOLE[2] + 0.5, HOLE[3], UP]); self.rail([HOLE[0], -13.0, UP], [HOLE[0], HOLE[3], UP]);
        for x in [53.6, 37.4] { self.put("bin", HERE, x, -1.2, if x > 50.0 { UP } else { 0.0 }); }
    }
    /// a glass balustrade with a steel rail
    pub fn rail(&mut self, a: accra_rooms::P, b: accra_rooms::P) { let l = (b[0] - a[0]).hypot(b[1] - a[1]); let d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; let s = Spot { o: a, d }; self.h.glass.quad([s.at(0.0, 0.0, 0.08), s.at(l, 0.0, 0.08), s.at(l, 0.0, 1.05), s.at(0.0, 0.0, 1.05)], GLASS, 0); let m = &mut self.h.solid; s.boxed(m, l / 2.0, 0.0, 0.0, l, 0.10, 0.10, STEEL, ANODISED); rod(m, s.at(0.0, 0.0, 1.08), s.at(l, 0.0, 1.08), 0.026, 10, STEEL, CHROME); let n = (l / 1.4).ceil() as i32; for i in 0..=n { s.boxed(m, l * i as f32 / n as f32, 0.0, 0.1, 0.02, 0.05, 0.96, STEEL, ANODISED); } let w = (a[0] - b[0]).abs(); let q = (a[1] - b[1]).abs(); self.block(Spot { o: [(a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0, a[2]], d: [1.0, 0.0] }, 0.0, 0.0, w.max(0.12), q.max(0.12), 1.1); }

    /// the kerb before the glass: stone paving, curved steel frames that carry a canopy of milky panes, the drop-off road and its parapet
    pub fn kerb(&mut self) {
        let (y0, y1, y2) = (FRONT, FRONT + 11.0, FRONT + 21.5); let (x0, x1) = (-66.0, 66.0); let steel: C = [92, 108, 118]; let m = &mut self.h.solid;
        flat(m, [x0, y0, x1, y1], -0.012, [150, 142, 130], CONCRETE); flat(m, [x0, y1 + 0.3, x1, y2], -0.15, [66, 66, 68], ROAD); HERE.boxed(m, 0.0, y1 + 0.15, -0.15, x1 - x0, 0.3, 0.14, [184, 182, 176], CONCRETE); for i in 0..22 { flat(m, [x0 + i as f32 * 6.0, y1 + 5.4, x0 + i as f32 * 6.0 + 3.0, y1 + 5.52], -0.146, [226, 224, 216], PAINT); }
        for i in 0..9 { let x = 12.0 + i as f32 * 0.9; flat(m, [x, y1 + 0.35, x + 0.45, y2 - 0.4], -0.146, [236, 184, 28], PAINT); }
        HERE.boxed(m, 0.0, y2 + 0.15, -0.15, x1 - x0, 0.3, 1.15, [188, 184, 176], CONCRETE); rod(m, [x0, y2 + 0.15, 1.18], [x1, y2 + 0.15, 1.18], 0.05, 8, STEEL, SATIN); for i in 0..45 { let x = x0 + i as f32 * 3.0; rod(m, [x, y2 + 0.15, 1.0], [x, y2 + 0.15, 1.18], 0.03, 5, STEEL, SATIN); }
        // (the canopy: each frame springs from the kerb, leans in over the paving, and reaches back over the road)
        let shape = |t: f32| -> (f32, f32) { let q = [(y1 - 0.7, -0.1), (y1 - 0.9, 2.6), (y1 - 0.2, 5.2), (y1 - 3.6, 6.9), (y1 - 8.6, 7.7)]; let k = ((t * 4.0) as usize).min(3); let u = t * 4.0 - k as f32; let g = |i: i32| q[i.clamp(0, 4) as usize]; let (p0, p1, p2, p3) = (g(k as i32 - 1), g(k as i32), g(k as i32 + 1), g(k as i32 + 2)); let c = |a: f32, b: f32, c: f32, d: f32| 0.5 * (2.0 * b + (c - a) * u + (2.0 * a - 5.0 * b + 4.0 * c - d) * u * u + (3.0 * b - a - 3.0 * c + d) * u * u * u); (c(p0.0, p1.0, p2.0, p3.0), c(p0.1, p1.1, p2.1, p3.1)) };
        let n = if self.level > 1 { 18 } else { 11 }; let mut x = x0 + 3.0; while x < x1 { let path: Vec<[f32; 3]> = (0..=n).map(|i| { let (y, z) = shape(i as f32 / n as f32); [x, y, z] }).collect(); let r: Vec<f32> = (0..=n).map(|i| { let t = i as f32 / n as f32; 0.30 - 0.18 * t }).collect(); tube(m, &path, &r, if self.level > 1 { 10 } else { 7 }, steel, SATIN); let (ay, az) = shape(0.52); tube(m, &[[x, ay, az], [x, y1 + 2.2, 7.3], [x, y1 + 4.6, 7.6]], &[0.17, 0.13, 0.08], 8, steel, SATIN); x += 9.0; }
        for (t, r) in [(0.52f32, 0.16f32), (0.76, 0.09), (1.0, 0.11)] { let (y, z) = shape(t); rod(m, [x0, y, z + 0.1], [x1, y, z + 0.1], r, 9, steel, SATIN); } rod(m, [x0, y1 + 4.6, 7.65], [x1, y1 + 4.6, 7.65], 0.10, 8, steel, SATIN);
        let rows = 6; let top = |i: usize| -> (f32, f32) { let t = i as f32 / rows as f32; let y = y1 + 4.6 - t * 13.2; (y, 7.75 + 0.2 * (t * 3.1).sin()) }; for i in 0..rows { let (a, b) = (top(i), top(i + 1)); for k in 0..44 { let (u, v) = (x0 + k as f32 * 3.0, x0 + (k + 1) as f32 * 3.0); let q = [[u, a.0, a.1], [v, a.0, a.1], [v, b.0, b.1], [u, b.0, b.1]]; m.quad(q, [206, 214, 216], SATIN); } rod(m, [x0, a.0, a.1 - 0.05], [x1, a.0, a.1 - 0.05], 0.04, 5, steel, SATIN); }
        for i in 0..14 { let x = x0 + 4.0 + i as f32 * 9.6; let p = [x, y0 + 5.2, 7.3]; self.put("pendant", HERE, p[0], p[1], p[2]); self.lamp([p[0], p[1], p[2] - 0.05], 0); }
        for i in 0..30 { let x = x0 + 3.0 + i as f32 * 4.4; if (12.0..20.5).contains(&x) { continue; } self.put("bollard", HERE, x, y1 - 0.35, 0.0); }
        // the terminal's own front over the doors, seen from outside
        { let s = Spot { o: [(BAY0 + BAY1) / 2.0, FRONT + 0.16, 0.0], d: [1.0, 0.0] }; let w = BAY1 - BAY0; let m = &mut self.h.solid; wall(m, s, -w / 2.0, w / 2.0, 4.7, 8.0, [206, 206, 200], PANEL); for (a, b) in [(x0, BAY0), (BAY1, x1)] { wall(m, HERE_AT(FRONT + 0.16), a, b, 0.0, 8.0, [206, 206, 200], PANEL); } }
        for (x, id) in [(-22.0, 207), (6.0, 208)] { let s = Spot { o: [x, FRONT + 0.16, 0.0], d: [1.0, 0.0] }; self.sign(s, 0.0, 0.14, 5.5, 5.6, 0.82, id); s.boxed(&mut self.h.solid, 0.0, 0.06, 5.05, 5.7, 0.14, 0.9, BLACK, SATIN); }
        for (x, n) in [(-30.0, 8), (28.0, 10)] { for i in 0..n { self.put("trolley", Spot { o: [x, y0 + 1.4, 0.0], d: [0.0, 1.0] }, 0.0, i as f32 * 0.24, 0.0); } self.block(HERE, x - n as f32 * 0.12, y0 + 1.4, n as f32 * 0.24 + 1.0, 0.7, 1.0); }
        for x in [-12.0, 34.5] { let s = Spot { o: [x, y0 + 7.4, 0.0], d: [1.0, 0.0] }; self.put("trough", s, 0.0, 0.0, 0.0); for j in 0..3 { self.put("bush", s, j as f32 - 1.0, 0.0, 0.42); } self.block(s, 0.0, 0.0, 3.1, 0.6, 1.0); }
        self.stand([x0, FRONT - 0.3, x1, y1 + 0.3], 0.0, 0.0, 0); self.stand([x0, y1 + 0.3, x1, y2 + 0.4], -0.15, -0.15, 0); for x in [x0, x1] { self.block(HERE, x, (y0 + y2) / 2.0, 0.3, y2 - y0, 3.0); } self.block(HERE, 0.0, y2 + 0.15, 140.0, 0.4, 1.3); for (a, b) in [(x0, BAY0), (BAY1, x1)] { self.block(HERE, (a + b) / 2.0, FRONT, b - a, 0.4, 8.0); }
    }

    /// the room behind the staff doors at the hall's far end: a desk before a wall of screens that show what the cameras see
    pub fn watch_room(&mut self) {
        let (x0, x1, y0, y1, h) = (X1 + 0.42, X1 + 7.6, 14.4, 24.8, 2.9); let mid = (y0 + y1) / 2.0; let m = &mut self.h.solid; let grey: C = [150, 158, 166];
        flat(m, [X1 - 0.02, y0, x1, y1], 0.003, [92, 98, 108], CARPET); over(m, [x0, y0, x1, y1], h, [230, 232, 230], CEILING); let far = Spot { o: [x1, mid, 0.0], d: [0.0, 1.0] }; let w = y1 - y0; wall(m, far, -w / 2.0, w / 2.0, 0.0, h, grey, PAINT); for (y, d) in [(y0, [1.0, 0.0]), (y1, [-1.0, 0.0])] { wall(m, Spot { o: [(x0 + x1) / 2.0, y, 0.0], d }, -(x1 - x0) / 2.0, (x1 - x0) / 2.0, 0.0, h, grey, PAINT); }
        let door = DEEP / 2.0; let near = Spot { o: [x0, mid, 0.0], d: [0.0, -1.0] }; let o = mid - door; wall(m, near, -w / 2.0, o - 1.35, 0.0, h, grey, PAINT); wall(m, near, o + 1.35, w / 2.0, 0.0, h, grey, PAINT); wall(m, near, o - 1.35, o + 1.35, 2.3, h, grey, PAINT);
        for e in [-1.0f32, 1.0] { HERE.boxed(m, X1 + 0.2, door + e * 1.36, 0.0, 0.5, 0.12, 2.75, WHITE, SATIN); } over(m, [X1 - 0.02, door - 1.35, x0, door + 1.35], 2.3, WHITE, SATIN);
        // three by three screens in a dark frame, a long desk, two chairs
        far.boxed(m, 0.0, 0.06, 0.95, 5.2, 0.12, 1.9, [22, 23, 27], SATIN); for i in 0..9 { let (a, b) = ((i % 3) as f32 - 1.0, 1.0 - (i / 3) as f32); let p = far.at(a * 1.66, 0.13, 1.9 + b * 0.6); self.h.screens.extend([p[0], p[1], p[2], 1.58, 0.56]); }
        let m = &mut self.h.solid; far.boxed(m, 0.0, 1.85, 0.72, 4.6, 0.85, 0.04, [150, 112, 76], WOOD); for x in [-2.2, 0.0, 2.2] { far.boxed(m, x, 1.85, 0.0, 0.05, 0.75, 0.72, [60, 64, 72], SATIN); } for x in [-1.1, 1.0] { far.boxed(m, x, 1.6, 0.76, 0.5, 0.03, 0.32, BLACK, SATIN); far.boxed(m, x, 1.95, 0.76, 0.44, 0.15, 0.02, BLACK, SATIN); }
        for (x, a) in [(-1.1f32, 0.3f32), (1.0, -0.5)] { let p = far.at(x, 2.75, 0.0); self.put("chair", Spot { o: p, d: [-(1.57 + a).cos(), -(1.57 + a).sin()] }, 0.0, 0.0, 0.0); self.block(Spot { o: p, d: [1.0, 0.0] }, 0.0, 0.0, 0.45, 0.45, 0.9); } self.block(far, 0.0, 1.85, 4.6, 0.85, 0.9);
        for y in [15.8, 19.6, 23.4] { for x in [58.2f32, 61.4] { over(&mut self.h.solid, [x - 0.6, y - 0.15, x + 0.6, y + 0.15], h - 0.006, [255, 250, 240], LAMP); self.lamp([x, y, h - 0.08], 2); } }
        self.block(HERE, x1 + 0.1, mid, 0.3, w, 3.0); self.block(HERE, (x0 + x1) / 2.0, y0 - 0.1, x1 - x0 + 1.0, 0.3, 3.0); self.block(HERE, (x0 + x1) / 2.0, y1 + 0.1, x1 - x0 + 1.0, 0.3, 3.0);
        self.door(Spot { o: [X1 + 0.34, door, 0.0], d: [0.0, 1.0] }, "flap", 0.95, true); self.h.shut.push(([x0, y0, -0.1, x1, y1, h], self.h.moves.doors.len() - 1)); self.jambs(Spot { o: [X1 + 0.34, door, 0.0], d: [0.0, 1.0] }, 1.32, 2.31);
    }
    pub fn hall_cams(&mut self) {
        let wall = |x: f32, y: f32, d: [f32; 2]| Spot { o: [x, y, 0.0], d };
        self.camera(wall(BEAMS[1], 0.75, [1.0, 0.0]), 0.0, 0.0, 4.35); self.camera(wall(BEAMS[3], 0.75, [1.0, 0.0]), 0.0, 0.0, 4.35); self.camera(wall(X0 + 0.1, 30.0, [0.0, -1.0]), 0.0, 0.0, 4.1); self.camera(wall(X1 - 0.1, 9.0, [0.0, 1.0]), 0.0, 0.0, 4.1);
        self.camera(wall(BEAMS[2], DEEP - 0.42, [-1.0, 0.0]), 0.0, 0.0, 4.4); self.camera(wall(BEAMS[4], DEEP + 0.42, [1.0, 0.0]), 0.0, 0.0, 4.4); self.camera(Spot { o: [-20.0, -7.9, UP], d: [0.0, 1.0] }, 0.0, 0.0, 3.0); self.camera(wall(X1 - 0.1, -4.0, [0.0, 1.0]), 0.0, 0.0, 3.2); self.camera(wall(-5.0, FRONT + 0.25, [1.0, 0.0]), 0.0, 0.0, 4.6);
    }
}
#[allow(non_snake_case)]
fn HERE_AT(y: f32) -> Spot { Spot { o: [0.0, y, 0.0], d: [1.0, 0.0] } }
