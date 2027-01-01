//! What lies off the pier and under it: the two lounges one goes down to for an aircraft that stands away from the bridges, the clinic, the prayer room, the office that keeps what was lost; and the way
//! aboard: into the aircraft at the bridges, over the apron to the one that lets down its own stairs, up Kobina's boarding truck to the jumbo's door. (docs/research/airport: two bus lounges and a lost and
//! found are on the plan, the clinic and the prayer room are known to be there and not where.) Lengths of a side are given outwards from the building's middle and laid on both (`e`).
use crate::{gallery::*, hall::*, moves::length, plane, terminal::DOWN};
use accra_rooms::{finish::*, furniture, lift::Mark, shape::*, Mesh};
use wasm_bindgen::prelude::*;

/// a lounge from and to, where the landing at the pier's level begins, its back; the room's ceiling; the head of its glass over its floor; its two doors
const U: [f32; 2] = [142.0, 166.0]; const WELL: f32 = 161.6; const BACK: f32 = -31.4; const LID: f32 = -3.4; const HEAD: f32 = 3.6; const PANES: f32 = 3.5; const DOORS: [f32; 2] = [149.0, 159.0];
const IN: f32 = -38.6; const FACE: f32 = -55.28; const LIGHT: C = [240, 240, 237]; const FLOOR: C = [196, 194, 189]; const FRAME: C = [52, 55, 60]; const WARM: C = [232, 224, 208];
/// the aircraft away from the bridges: the regional jet at the eastern lounge, the jumbo at the western; both look to the building. Where the truck's middle is, its front to the jumbo
pub const STANDS: [[f32; 2]; 2] = [[164.0, -112.0], [-150.0, -121.0]]; /** the jumbo's front door on its left: its middle aft, the truck's own front edge from the hull's middle */ const JUMBO: [f32; 2] = [9.18, 3.25];
pub const TRUCK: [f32; 2] = [STANDS[1][0] - JUMBO[1] - 7.31, STANDS[1][1] - JUMBO[0]];
/// how far one sees down here: a floor the walk may use up to
/// the floodlight masts of the apron: at the head of the stands, between one bridge and the next (the game's own `pitch_mast`, src/render/lights/doc.ts)
/// and one beside each of the two stands away from them. x, y, the way it faces (degrees from +y, clockwise)
pub const MASTS: [[f32; 3]; 8] = [[-185.0, -66.0, 180.0], [-131.0, -66.0, 180.0], [-59.0, -66.0, 180.0], [14.0, -66.0, 180.0], [84.0, -66.0, 180.0], [167.0, -66.0, 180.0], [139.0, -106.0, 115.0], [-186.0, -112.0, 110.0]];
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn masts() -> Vec<f32> { MASTS.concat() }
pub const APRON: [f32; 4] = [-190.0, -212.0, 215.0, 2.0];

/// for the page: where each of them stands, and the truck
#[wasm_bindgen]
pub fn stand_of(k: usize) -> Vec<f32> { if k < 2 { STANDS[k].to_vec() } else { TRUCK.to_vec() } }
/// a place in a bus lounge, or on the way down to one
pub fn in_lounge(x: f32, y: f32, z: f32) -> bool { x.abs() > U[0] - 0.1 && x.abs() < U[1] + 0.1 && y < BACK + 0.1 && y > FACE && (y > IN - 0.1 || z < LID - 0.05) }

/// a couch one is looked at on: a padded top on four legs, its head a little up, paper drawn over it
pub(crate) fn couch(far: bool) -> Mesh {
    let mut m = Mesh::default(); let blue: C = [44, 92, 112]; for x in [-0.27f32, 0.27] { for y in [-0.80f32, 0.80] { HERE.boxed(&mut m, x, y, 0.0, 0.04, 0.04, 0.60, STEEL, ANODISED); } HERE.boxed(&mut m, x, 0.0, 0.56, 0.04, 1.64, 0.05, STEEL, ANODISED); HERE.boxed(&mut m, x, 0.0, 0.14, 0.025, 1.58, 0.025, STEEL, ANODISED); }
    if far { HERE.boxed(&mut m, 0.0, 0.0, 0.61, 0.66, 1.9, 0.10, blue, LEATHER); } else { furniture::pad(&mut m, [0.0, -0.30, 0.61], [0.33, 0.64, 0.10], 0.03, 12, blue); furniture::pad(&mut m, [0.0, 0.64, 0.61], [0.33, 0.29, 0.15], 0.03, 12, blue); }
    HERE.boxed(&mut m, 0.0, -0.31, 0.705, 0.50, 1.20, 0.008, WHITE, CLOTH); m
}

impl Build {
    fn level(&mut self, s: Spot, a: f32, b: f32, deep: f32, z: f32, up: bool, c: C, f: u8) { let q = |x: f32, y: f32| s.at(x, y, z); let v = [q(a, -deep), q(b, -deep), q(b, 0.0), q(a, 0.0)]; self.h.solid.quad(if up { v } else { [v[3], v[2], v[1], v[0]] }, c, f); }
    /// a room behind a wall: `s` in its front, looking out of it. A door of one leaf at `door`; a window (from, to, its sill, its head), glazed or open over a counter
    fn cell(&mut self, s: Spot, w: f32, deep: f32, high: f32, door: f32, window: Option<[f32; 4]>, glazed: bool, floor: (C, u8), walls: C) {
        let h = w / 2.0; let (wide, tall) = (0.98f32, 2.14f32); let mut opens = vec![(door, wide, tall, 0.0)]; if let Some(q) = window { opens.push(((q[0] + q[1]) / 2.0, q[1] - q[0], q[3], 0.0)); } opens.sort_by(|a, b| a.0.total_cmp(&b.0));
        let back = Spot { o: s.at(0.0, -0.16, 0.0), d: [-s.d[0], -s.d[1]] }; let turned: Vec<_> = opens.iter().rev().map(|o| (-o.0, o.1, o.2, o.3)).collect(); pierced(&mut self.h.solid, s, -h, h, high + 0.02, &opens, LIGHT, PANEL); pierced(&mut self.h.solid, back, -h, h, high, &turned, walls, PAINT);
        let mut x = -h; for o in opens.iter().chain([&(h + 1.0, 2.0, 0.0, 0.0)]) { let b = (o.0 - o.1 / 2.0).min(h); if b > x { self.block(s, (x + b) / 2.0, -0.08, b - x, 0.16, high); wall(&mut self.h.solid, Spot { o: s.at(0.0, 0.012, 0.0), d: s.d }, x, b, 0.0, 0.14, BLACK, SATIN); } x = o.0 + o.1 / 2.0; }
        self.h.shut.extend((window.is_none() || glazed).then(|| { let (p, q) = (s.at(-h, -deep, 0.0), s.at(h, -0.17, 0.0)); ([p[0].min(q[0]), p[1].min(q[1]), s.o[2] - 0.1, p[0].max(q[0]), p[1].max(q[1]), s.o[2] + high], self.h.moves.doors.len()) }));
        { let m = &mut self.h.solid; for e in [-1.0f32, 1.0] { s.boxed(m, door + e * 0.4845, -0.08, 0.0, 0.075, 0.20, 2.17, STEEL, ANODISED); } s.boxed(m, door, -0.08, 2.098, 0.895, 0.20, 0.072, STEEL, ANODISED); } self.hinged(Spot { o: s.at(door, -0.10, 0.0), d: s.d }, "wc way in", 0.88, 1.5);
        if let Some([a, b, lo, hi]) = window { let c = (a + b) / 2.0; let m = &mut self.h.solid; wall(m, s, a, b, 0.0, lo, LIGHT, PANEL); wall(m, Spot { o: s.at(0.0, 0.012, 0.0), d: s.d }, a, b, 0.0, 0.14, BLACK, SATIN); wall(m, back, -b, -a, 0.0, lo, walls, PAINT); for x in [a + 0.02, b - 0.02] { s.boxed(m, x, -0.08, lo, 0.05, 0.22, hi - lo, FRAME, SATIN); } s.boxed(m, c, -0.08, hi - 0.05, b - a, 0.22, 0.06, FRAME, SATIN);
            if glazed { s.boxed(m, c, -0.08, lo - 0.01, b - a, 0.22, 0.05, FRAME, SATIN); s.boxed(m, c, -0.08, lo + 0.04, b - a - 0.06, 0.012, hi - lo - 0.09, [214, 226, 226], GLOSS); } else { s.boxed(m, c, -0.05, lo - 0.02, b - a + 0.1, 0.62, 0.05, [232, 234, 232], MARBLED); } self.block(s, c, -0.08, b - a, 0.3, high); }
        self.level(s, -h, h, deep, 0.006, true, floor.0, floor.1); self.level(s, -h, h, deep, high, false, WHITE, CEILING); let out = s.at(0.0, -deep, 0.0); self.solid(Spot { o: out, d: s.d }, -h, h, high, walls, PAINT);
        for e in [-1.0f32, 1.0] { self.solid(Spot { o: s.at(e * h, -deep / 2.0, 0.0), d: [s.d[1] * -e, -s.d[0] * -e] }, -deep / 2.0, deep / 2.0, high, walls, PAINT); }
    }
    /// what a room's front says over its door: a board of dark steel, its words lit
    fn named(&mut self, s: Spot, x: f32, z: f32, w: f32, h: f32, id: u32) { s.boxed(&mut self.h.solid, x, 0.03, z - h / 2.0 - 0.03, w + 0.08, 0.06, h + 0.06, BLACK, SATIN); self.sign(s, x, 0.065, z, w, h, id); }

    // ------------------------------------------------------------------ the lounges under the pier
    /// down from the pier through an opening in its wall: two escalators, a stair, a lift; then a room with its seats to the glass and two doors to the apron
    pub fn lounge_below(&mut self, e: f32) {
        let r = |u0: f32, u1: f32, y0: f32, y1: f32| { let (a, b) = (e * u0, e * u1); [a.min(b), y0, a.max(b), y1] }; let mid = e * (U[0] + U[1]) / 2.0; let half = (U[1] - U[0]) / 2.0; let low = DOWN; let toward = [0.0, -e]; let inward = [0.0, e];
        { let q = r(U[0], WELL, IN, BACK + 8.0); self.carve([q[0], IN + 0.06, -0.05, q[2], BACK + 8.0, 0.05]); } self.stand(r(U[0], U[1], FACE, BACK), low, low, 0);
        let m = &mut self.h.solid; flat(m, r(U[0], U[1], FACE, BACK), low, FLOOR, FLAG); over(m, r(U[0], U[1], -55.0, IN), LID, LIGHT, CEILING); over(m, r(U[0], U[1], IN - 0.02, BACK), HEAD, LIGHT, CEILING); flat(m, r(WELL, U[1], IN, BACK), 0.0, FLOOR, FLAG); over(m, r(WELL, U[1], IN, BACK), -0.4, LIGHT, CEILING);
        // (the floor's own edges over the stair, and what closes the room's ceiling to it)
        let edge = Spot { o: [0.0, IN, 0.0], d: [1.0, 0.0] }; let q = r(U[0], WELL, 0.0, 1.0); wall(m, edge, q[0], q[2], LID, 0.0, PALE, PANEL); let q = r(WELL, U[1], 0.0, 1.0); wall(m, edge, q[0], q[2], LID, -0.4, PALE, PANEL); wall(m, Spot { o: [e * WELL, (IN + BACK) / 2.0, 0.0], d: inward }, (IN - BACK) / 2.0, (BACK - IN) / 2.0, -0.4, 0.0, WHITE, SATIN);
        self.solid(Spot { o: [mid, BACK, low], d: [-1.0, 0.0] }, -half, half, HEAD - low, LIGHT, PAINT); for (u, d) in [(U[0], toward), (U[1], inward)] { let b = (BACK - IN) / 2.0; self.solid(Spot { o: [e * u, BACK - b, low], d }, -b, b, HEAD - low, PALE, PANEL); let a = (IN - FACE) / 2.0; self.solid(Spot { o: [e * u, IN - a, low], d }, -a, a, LID - low, PALE, PANEL); }
        // ---- the way down
        let l = length(-low); let foot = |y: f32| Spot { o: [e * (WELL - l), y, low], d: toward }; self.escalator(foot(-37.25), -low, true); self.escalator(foot(-35.55), -low, false); self.stairs(foot(-33.1), 2.3, -low, l); self.lift(Spot { o: [e * 164.5, -34.0, 0.0], d: [0.0, 1.0] }, [low, 0.0], [Mark::G, Mark::One], HEAD);
        self.rail([e * U[0], IN + 0.03, 0.0], [e * WELL, IN + 0.03, 0.0]); for (a, b) in [(IN, -38.06), (-34.74, -34.34), (-31.86, BACK)] { self.rail([e * WELL, a, 0.0], [e * WELL, b, 0.0]); }
        for (k, y) in [(0, -37.0f32), (1, -33.4)] { for i in 0..5 { let p = [e * (U[0] + 3.0 + i as f32 * 4.5), y]; self.strip(p[0], p[1], HEAD, 2.4, 0.24); if (i + k) % 2 == 0 { self.lamp([p[0], p[1], HEAD - 0.08], 2); } } } for y in [-36.8, -33.0] { self.down(e * 163.0, y, -0.4, true); }
        facets(&mut self.h.solid, Spot { o: [mid, BACK, 0.0], d: [-1.0, 0.0] }, 0.0, 0.05, low + 1.6, 17.6, 4.4, (20, 5), 230 + e as i32);
        // (over the opening, from the pier: which gates are down there)
        self.hung(Spot { o: [e * 163.8, IN - 1.2, 0.0], d: [-1.0, 0.0] }, 0.0, 3.2, 3.7, 0.50, if e < 0.0 { 360 } else { 361 }, if e < 0.0 { 360 } else { 361 }, 6.0);
        // ---- the glass to the apron, in the building's outer face (arrivals.rs opens that: `gape`)
        { let g = Spot { o: [mid, -55.14, low], d: [1.0, 0.0] }; let m = &mut self.h.solid; wall(m, Spot { o: [mid, -55.0, low], d: [1.0, 0.0] }, -half, half, PANES, LID - low, LIGHT, PAINT); over(m, r(U[0], U[1], FACE, -55.0), low + PANES, LIGHT, SATIN); for z in [2.5f32, PANES - 0.09] { g.boxed(m, 0.0, 0.0, z, 2.0 * half, 0.12, 0.09, FRAME, SATIN); }
          let ways: Vec<f32> = { let mut v: Vec<f32> = DOORS.iter().map(|u| e * u - mid).collect(); v.sort_by(f32::total_cmp); v }; let mut a = -half; for x in ways.iter().copied().chain([half + 1.6]) { let b = (x - 1.64).min(half); let n = ((b - a) / 1.9).round().max(1.0) as i32; for i in 0..=n { g.boxed(m, a + (b - a) * i as f32 / n as f32, 0.0, 0.0, 0.08, 0.14, PANES, FRAME, SATIN); } g.boxed(m, (a + b) / 2.0, 0.0, 0.0, b - a, 0.12, 0.16, FRAME, SATIN); self.h.glass.quad([g.at(b, 0.0, 0.16), g.at(a, 0.0, 0.16), g.at(a, 0.0, PANES), g.at(b, 0.0, PANES)], GLASS, 0); self.h.walk.blocks.push([mid + a, -55.32, mid + b, -54.98, low, low + PANES]); a = x + 1.64; }
          for x in ways { self.h.glass.quad([g.at(x + 1.64, 0.0, 2.59), g.at(x - 1.64, 0.0, 2.59), g.at(x - 1.64, 0.0, PANES), g.at(x + 1.64, 0.0, PANES)], GLASS, 0); self.door(Spot { o: g.at(x, 0.0, 0.0), d: g.d }, "leaf", 1.6, false); } }
        // ---- to wait in: rows back to back either side of the two ways, a desk and its screen at each, something green
        for (u, rows) in [(145.1f32, 1), (152.65, 1), (155.35, 1), (163.3, 1)] { let _ = rows; for (y, d) in [(-51.3f32, -1.0f32), (-50.3, 1.0), (-47.3, -1.0), (-46.3, 1.0)] { let s = Spot { o: [e * u, y, low], d: [d, 0.0] }; self.seat(if (u as i32 + y as i32) % 3 == 0 { "seats blue" } else { "seats" }, s, 0.0, 0.0); } }
        for (i, u) in DOORS.into_iter().enumerate() { let n = if e < 0.0 { 1 - i } else { 2 + i } as u32; let p = Spot { o: [e * (u + if i == 0 { 2.6 } else { -2.6 }), -53.4, low], d: [1.0, 0.0] }; self.put("podium", p, 0.0, 0.0, 0.0); self.block(p, 0.0, 0.0, 1.6, 0.7, 1.2); let h = Spot { o: [e * u, -54.5, low], d: [1.0, 0.0] }; self.hung(h, -0.9, 2.86, 1.2, 0.70, 362 + n, 362 + n, LID - low); let to = if e < 0.0 { 371 } else { 370 }; self.hung(h, 0.75, 2.86, 1.60, 0.70, to, to, LID - low); }
        for u in [143.0f32, 165.0] { let p = Spot { o: [0.0, 0.0, low], d: [1.0, 0.0] }; self.plant(p, e * u, -54.2, 0.0); self.block(p, e * u, -54.2, 0.5, 0.5, 1.2); } { let p = Spot { o: [0.0, 0.0, low], d: [1.0, 0.0] }; self.put("bin", p, e * 142.6, -43.0, 0.0); self.block(p, e * 142.6, -43.0, 0.46, 0.46, 0.9); }
        for (u, d, id) in [(U[0], toward, 256u32), (U[1], inward, 289)] { let s = Spot { o: [e * u, -47.6, low], d }; s.boxed(&mut self.h.solid, 0.0, 0.015, 0.85, 4.1, 0.03, 2.3, BLACK, SATIN); self.sign(s, 0.0, 0.04, 2.0, 4.0, 2.2, id); }
        for i in 0..4 { for y in [-52.6f32, -48.8, -44.6, -40.8] { let x = e * (U[0] + 3.0 + i as f32 * 6.0); self.strip(x, y, LID, 3.2, 0.26); self.lamp([x, y, LID - 0.08], 2); } } for i in 0..3 { self.down(e * (146.0 + i as f32 * 5.0), -35.0, HEAD, true); }
    }
    /// the building's outer face at a lounge taken away for its glass (the face is arrivals' own)
    pub fn gape(&mut self) { for e in [-1.0f32, 1.0] { let (a, b) = (e * U[0], e * U[1]); self.carve([a.min(b), FACE - 0.2, DOWN - 0.01, a.max(b), -55.1, DOWN + PANES]); } }

    // ------------------------------------------------------------------ the clinic and the prayer room, past the eastern lounge
    pub fn clinic(&mut self, s: Spot) {
        let (w, deep, high) = (10.0f32, 7.0f32, 3.0f32); wall(&mut self.h.solid, s, -w / 2.0, w / 2.0, high + 0.02, 3.6, LIGHT, PANEL); self.cell(s, w, deep, high, -3.9, Some([-2.4, 4.4, 0.9, 2.35]), true, ([172, 184, 180], FLAG), [236, 240, 238]); self.named(s, 1.0, 2.90, 3.4, 0.62, 366); let back = [-s.d[0], -s.d[1]];
        // (who comes in sees the desk; who waits has their back to the window; two couches behind curtains along the far wall)
        { let m = &mut self.h.solid; s.boxed(m, -1.2, -3.0, 0.0, 1.9, 0.62, 1.02, WHITE, GLOSS); s.boxed(m, -1.2, -3.0, 1.02, 2.0, 0.76, 0.04, [232, 234, 232], MARBLED); s.boxed(m, -1.2, -2.685, 0.35, 1.5, 0.012, 0.16, [14, 122, 90], SATIN); } self.block(s, -1.2, -3.0, 2.0, 0.76, 1.1); self.put("office chair", Spot { o: s.at(-1.2, -3.8, 0.0), d: s.d }, 0.0, 0.0, 0.0);
        for x in [0.9f32, 3.5] { self.seat("seats blue", Spot { o: s.at(x, -0.62, 0.0), d: back }, 0.0, 0.0); }
        for (i, x) in [0.9f32, 3.5].into_iter().enumerate() { self.put("couch", s, x, -deep + 1.15, 0.0); self.block(s, x, -deep + 1.15, 0.7, 1.95, 0.9); let c = x - 1.28; { let m = &mut self.h.solid; let n = 18; let at = |k: i32, z: f32| { let t = k as f32 / n as f32; s.at(c + 0.035 * (k as f32 * 1.9).sin(), -deep + 0.05 + t * 2.5, z) }; for k in 0..n { let q = [at(k, 0.28), at(k + 1, 0.28), at(k + 1, 2.1), at(k, 2.1)]; let g: C = [150, 190, 186]; m.quad(q, g, CLOTH); m.quad([q[1], q[0], q[3], q[2]], g, CLOTH); } s.boxed(m, c, -deep + 1.3, 2.1, 0.03, 2.6, 0.03, STEEL, ANODISED); for y in [0.06f32, 2.56] { s.boxed(m, c, -deep + y, 2.1, 0.02, 0.02, high - 2.1, STEEL, ANODISED); } } self.block(s, c, -deep + 1.3, 0.06, 2.5, 2.1); let _ = i; }
        // (along the near wall: where hands are washed, a cupboard of what is given out, what is stood on; letters to be read across the room)
        let side = Spot { o: s.at(-w / 2.0, -4.6, 0.0), d: [s.d[1], -s.d[0]] }; self.put("fix-basin", side, 1.2, 0.0, 0.0); self.put("fix-soap", side, 1.57, 0.0, 0.985); self.block(side, 1.2, 0.21, 0.6, 0.42, 1.0);
        { let m = &mut self.h.solid; side.boxed(m, -0.6, 0.2, 0.0, 1.3, 0.40, 1.95, [226, 230, 230], GLOSS); side.boxed(m, -0.6, 0.405, 0.9, 1.2, 0.012, 1.0, [60, 78, 84], GLOSS); side.boxed(m, -0.6, 0.41, 0.06, 0.014, 0.014, 0.8, STEEL, ANODISED); for (a, b) in [(0.34, 0.11), (0.11, 0.34)] { side.boxed(m, -0.6, 0.413, 1.40 - b / 2.0, a, 0.012, b, [14, 142, 78], SATIN); } } self.block(side, -0.6, 0.2, 1.3, 0.4, 2.0);
        let far = Spot { o: s.at(0.0, -deep, 0.0), d: s.d }; self.sign(far, -2.3, 0.02, 1.75, 0.70, 1.05, 372); for x in [-3.2f32, 0.0, 3.2] { for y in [-1.8f32, -5.0] { let p = s.at(x, y, high); self.strip(p[0], p[1], p[2], 1.2, 0.5); self.lamp([p[0], p[1], p[2] - 0.08], 2); } } let p = s.at(w / 2.0 - 0.5, -3.6, 0.0); self.plant(HERE, p[0], p[1], 0.0); self.block(HERE, p[0], p[1], 0.5, 0.5, 1.2);
    }
    /// shoes off by the door, rugs in rows to Mecca (64 degrees east of north from here; the building's length runs 22.8), chairs for who cannot kneel
    pub fn prayer(&mut self, s: Spot) {
        let (w, deep, high) = (10.0f32, 7.0f32, 3.0f32); wall(&mut self.h.solid, s, -w / 2.0, w / 2.0, high + 0.02, 3.6, LIGHT, PANEL); self.cell(s, w, deep, high, -3.9, None, false, ([96, 34, 40], CARPET), WARM); self.named(s, -1.2, 2.90, 3.4, 0.62, 367); self.named(s, -2.6, 1.55, 0.9, 0.54, 369);
        let (sn, cs) = (-41.2f32.to_radians()).sin_cos(); let (to, across) = ([cs, sn], [-sn, cs]); let mid = s.at(0.4, -deep / 2.0 - 0.3, 0.0);
        for i in -6i32..=6 { for j in -6i32..=6 { let c = [mid[0] + to[0] * i as f32 * 1.42 + across[0] * j as f32 * 0.84, mid[1] + to[1] * i as f32 * 1.42 + across[1] * j as f32 * 0.84]; let at = |a: f32, b: f32, z: f32| [c[0] + to[0] * a + across[0] * b, c[1] + to[1] * a + across[1] * b, z];
            let fits = [(-0.6f32, -0.36f32), (0.6, -0.36), (0.6, 0.36), (-0.6, 0.36)].iter().all(|q| { let p = at(q.0, q.1, 0.0); let (a, b) = (p[0] - s.o[0], p[1] - s.o[1]); let (x, y) = (a * s.d[0] + b * s.d[1], b * s.d[0] - a * s.d[1]); x.abs() < w / 2.0 - 0.3 && y < -1.0 && y > -deep + 0.75 && !(x < -2.7 && y > -2.1) }); if !fits { continue; }
            let own: [(C, C); 3] = [([24, 74, 60], [206, 172, 96]), ([36, 52, 104], [214, 196, 150]), ([112, 40, 30], [216, 184, 120])]; let (a, b) = own[(i * 2 + j).rem_euclid(3) as usize]; let m = &mut self.h.solid; for (k, (l, t, c)) in [(0.60f32, 0.36f32, a), (0.54, 0.30, b), (0.52, 0.28, a)].into_iter().enumerate() { let z = 0.012 + k as f32 * 0.002; m.quad([at(-l, -t, z), at(l, -t, z), at(l, t, z), at(-l, t, z)], c, CARPET); }
            let z = 0.019; m.quad([at(-0.40, -0.17, z), at(0.18, -0.17, z), at(0.18, 0.17, z), at(-0.40, 0.17, z)], b, CARPET); m.tri(at(0.18, -0.17, z), at(0.40, 0.0, z), at(0.18, 0.17, z), b, CARPET); } }
        { let shelf = Spot { o: s.at(-w / 2.0, -2.9, 0.0), d: [s.d[1], -s.d[0]] }; let m = &mut self.h.solid; for x in [-0.8f32, 0.8] { shelf.boxed(m, x, 0.18, 0.0, 0.03, 0.34, 1.1, [126, 84, 50], WOOD); } for z in [0.10f32, 0.42, 0.74, 1.07] { shelf.boxed(m, 0.0, 0.18, z, 1.57, 0.34, 0.03, [126, 84, 50], WOOD); } self.block(shelf, 0.0, 0.18, 1.63, 0.36, 1.1); }
        for i in 0..4 { let c = Spot { o: s.at(1.0 + i as f32 * 0.72, -deep + 0.42, 0.0), d: s.d }; self.put("chair", c, 0.0, 0.0, 0.0); self.block(c, 0.0, 0.0, 0.45, 0.45, 0.8); } let far = Spot { o: s.at(0.0, -deep, 0.0), d: s.d }; facets(&mut self.h.solid, far, -2.6, 0.03, 1.1, 3.4, 1.3, (8, 3), 244);
        for x in [-3.2f32, 0.0, 3.2] { for y in [-1.8f32, -5.0] { let p = s.at(x, y, high); self.down(p[0], p[1], p[2], true); } }
    }
    /// the office of what was left behind: a counter under a raised shutter, a door, shelves to the ceiling
    pub fn lost(&mut self, s: Spot, w: f32, deep: f32) {
        let high = 3.68; self.cell(s, w, deep, high, w / 2.0 - 1.1, Some([-w / 2.0 + 1.0, w / 2.0 - 3.0, 1.04, 2.5]), false, ([150, 150, 146], FLAG), [226, 230, 232]); self.named(s, -1.0, 3.12, 4.6, 0.78, 368); { let m = &mut self.h.solid; s.boxed(m, -1.0, -0.20, 2.46, w - 4.0, 0.06, 0.20, [150, 156, 160], RIBS); }
        let kinds = ["case navy", "carton", "case red", "duffel", "woven bag", "case black", "case teal", "carton", "case silver"]; let mut k = 0usize; let n = ((w - 1.2) / 2.1) as i32; let bay = (w - 1.2) / n as f32;
        for i in 0..n { let x = (i as f32 - (n - 1) as f32 / 2.0) * bay; let y = -deep + 0.40; { let m = &mut self.h.solid; for e in [-1.0f32, 1.0] { for g in [-0.34f32, 0.34] { s.boxed(m, x + e * (bay / 2.0 - 0.05), y + g, 0.0, 0.04, 0.04, 2.5, [66, 92, 128], SATIN); } } for z in [0.10f32, 0.98, 1.86] { s.boxed(m, x, y, z, bay - 0.06, 0.72, 0.035, [196, 200, 204], SATIN); } } self.block(s, x, y, bay, 0.74, 2.5);
            for z in [0.135f32, 1.015, 1.895] { for j in 0..3 { k += 1; if hash(k as i32, 7) < 0.16 { continue; } self.put(kinds[(k * 5 + k / 9) % kinds.len()], Spot { o: s.at(x + (j as f32 - 1.0) * 0.62, y, 0.0), d: s.d }, 0.0, 0.0, z); } } }
        self.put("office chair", Spot { o: s.at(-2.4, -1.5, 0.0), d: s.d }, 0.0, 0.0, 0.0); self.put("trolley", Spot { o: s.at(-w / 2.0 + 0.9, -2.0, 0.0), d: s.d }, 0.0, 0.0, 0.0); let p = s.at(-w / 2.0 + 0.9, -2.0, 0.0); self.block(Spot { o: p, d: s.d }, 0.0, 0.0, 0.7, 1.0, 1.0);
        for i in 0..10 { let p = s.at(((i % 5) as f32 - 2.0) * w / 5.2, if i < 5 { -1.9 } else { -4.9 }, high); self.strip(p[0], p[1], p[2], 1.8, 0.3); self.lamp([p[0], p[1], p[2] - 0.08], 2); }
    }

    // ------------------------------------------------------------------ the apron, and aboard
    /// a level or a sloping floor over an oblong: `z` at its near and its far end, along x or along y
    fn plank(&mut self, a: [f32; 2], b: [f32; 2], z: [f32; 2], along: usize) { let (x0, y0, x1, y1) = (a[0].min(b[0]), a[1].min(b[1]), a[0].max(b[0]), a[1].max(b[1])); let z = if a[along] < b[along] { z } else { [z[1], z[0]] }; let p = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; let h = if along == 0 { [z[0], z[1], z[1]] } else { [z[0], z[0], z[1]] }; self.h.walk.ramps.push(crate::walk::Ramp::new(&p, &h)); }
    /// inside the regional jet, its nose to the building at `o`: in by its left door, the flight deck forward, the aisle to the last row (its own page, and the game, walk it by wasm/accra-flight aboard.rs, which stoops and sits down as well).
    /// `own`: it lets down its stairs; else a bridge comes to its door
    pub fn aboard(&mut self, o: [f32; 2], own: bool) {
        let (d, sill, z) = (plane::DOOR, plane::DOOR[2], DOWN + 2.32); let p = |x: f32, aft: f32| [o[0] - x, o[1] - aft]; self.plank(p(1.5, 2.6), p(-1.3, 25.1), [z; 2], 1); if !own { self.plank(p(1.45, d[0] - 0.05), p(2.05, d[1] + 0.05), [DOWN + sill; 2], 1); } /* (its sill, over the gap to the bridge's own floor) */
        let mut line = |a: [f32; 2], b: [f32; 2], u: f32, v: f32| self.h.walk.sides.push([a[0], a[1], b[0], b[1], u, v]);
        // (as far out as the head may go: the wall leans in over it, `plane::lining`. A body is 0.28 m round)
        const W: f32 = 0.86;
        for (a, b) in [([-W, 4.02], [-W, 5.48]), ([-W, 5.48], [-0.45, 5.48]), ([0.45, 5.48], [W, 5.48]), ([-W, 4.02], [-0.48, 4.02]), ([0.48, 4.02], [W, 4.02]), ([W, 4.02], [W, d[0]]), ([W, d[1]], [W, 5.48]), ([W, d[0]], [1.72, d[0]]), ([W, d[1]], [1.72, d[1]]), ([-0.48, 4.02], [-0.48, 3.20]), ([0.48, 4.02], [0.48, 3.20]), ([-0.48, 3.20], [0.48, 3.20]), ([-0.45, 5.48], [-0.45, 25.0]), ([0.45, 5.48], [0.45, 25.0]), ([-0.45, 25.0], [0.45, 25.0])] { line(p(a[0], a[1]), p(b[0], b[1]), z, z); }
        if own { let c = (d[0] + d[1]) / 2.0; for g in [-0.60f32, 0.60] { line(p(1.72, c + g), p(2.90, c + g), DOWN + 1.70, DOWN); } self.plank(p(1.28, c - 0.62), p(2.93, c + 0.62), [z, DOWN], 0); }
        // (from under it: its body, its wings, its wheels)
        for (x, a, b, lo, hi) in [(1.25f32, 1.0f32, 30.0f32, 1.0f32, 2.1f32), (5.5, 14.5, 20.0, 1.2, 1.9), (2.6, 17.2, 19.4, 0.0, 1.9), (0.5, 3.6, 4.6, 0.0, 1.6)] { let (q, r) = (p(x, b), p(-x, a)); self.h.walk.blocks.push([q[0], q[1], r[0], r[1], DOWN + lo, DOWN + hi]); }
    }
    /// the truck's stairs and the jumbo's feet (tools/airport/truckpack.py draws the flight as high)
    fn truck(&mut self) {
        let t = TRUCK; let p = |x: f32, z: f32| [t[0] + z, t[1] + x]; let run = [(-4.70f32, 0.36f32), (-3.98, 0.48), (0.75, 3.86), (1.5, 4.50), (2.2, 5.15), (2.69, 5.47), (3.40, 5.47)]; for q in run.windows(2) { let (a, b) = (q[0], q[1]); self.plank(p(-0.72, a.0), p(0.75, b.0), [DOWN + a.1, DOWN + b.1], 0); for x in [-0.72f32, 0.75] { let (u, v) = (p(x, a.0), p(x, b.0)); self.h.walk.sides.push([u[0], u[1], v[0], v[1], DOWN + a.1, DOWN + b.1]); } }
        let top = DOWN + 5.47; self.plank(p(-1.6, 3.35), p(1.65, 7.30), [top; 2], 0); for (a, b) in [((-1.6f32, 3.40f32), (-0.72f32, 3.40f32)), ((0.75, 3.40), (1.65, 3.40)), ((-1.6, 3.40), (-1.6, 7.28)), ((1.65, 3.40), (1.65, 7.28)), ((-1.6, 7.28), (1.65, 7.28))] { let (u, v) = (p(a.0, a.1), p(b.0, b.1)); self.h.walk.sides.push([u[0], u[1], v[0], v[1], top, top]); }
        for (z0, z1, hi) in [(-3.1f32, 1.7f32, 0.85f32), (1.7, 3.65, 2.95)] { let (a, b) = (p(-1.48, z0), p(1.4, z1)); self.h.walk.blocks.push([a[0], a[1], b[0], b[1], DOWN, DOWN + hi]); }
        let o = STANDS[1]; for (x0, x1, a, b, lo) in [(-0.9f32, 0.9f32, 5.1f32, 6.7f32, 0.0f32), (1.0, 6.0, 26.4, 33.3, 0.0), (-6.0, -1.0, 26.4, 33.3, 0.0), (10.7, 13.7, 22.4, 27.0, 1.1), (-13.7, -10.7, 22.4, 27.0, 1.1)] { self.h.walk.blocks.push([o[0] + x0, o[1] - b, o[0] + x1, o[1] - a, DOWN + lo, DOWN + 3.0]); }
    }
    /// what of the apron is walked: round what stands on it, along the building's face, by a painted way to each stand
    pub fn apron(&mut self) {
        let a = APRON; self.stand([a[0], a[1], a[2], FACE + 0.3], DOWN, DOWN, 0); let mut x = a[0] - 1.0; for (p, q) in [(-U[1], -U[0]), (U[0], U[1]), (a[2] + 1.0, 0.0)] { self.h.walk.blocks.push([x, FACE - 0.06, p, -54.98, DOWN, DOWN + 4.0]); x = q; }
        for i in 0..8 { let x = 191.0 + i as f32 * 3.0; self.put("red barrier", Spot { o: [x, -57.0, DOWN], d: [1.0, 0.0] }, 0.0, 0.0, 0.0); } self.h.walk.blocks.push([189.5, -57.4, a[2] + 1.0, -56.6, DOWN, DOWN + 2.0]);
        for (door, to) in [(154.0f32, [STANDS[0][0] - 3.6, STANDS[0][1] - 4.79]), (-154.0, [TRUCK[0] - 5.6, TRUCK[1]])] { let m = &mut self.h.solid; let z = DOWN + 0.014; let (g, w): (C, C) = ([46, 104, 74], [226, 224, 216]); flat(m, [door - 7.0, -58.6, door + 7.0, -55.9], z, g, PAINT); let (x0, y0, x1, y1) = (to[0] - 1.1, to[1] - 1.2, to[0] + 1.1, -58.6); flat(m, [x0, y0, x1, y1], z, g, PAINT); for x in [x0, x1 - 0.12] { flat(m, [x, y0, x + 0.12, y1], z + 0.006, w, PAINT); } for k in 0..((y1 - y0) / 6.0) as i32 { let y = y1 - 3.0 - k as f32 * 6.0; m.tri([to[0] - 0.35, y, z + 0.006], [to[0], y - 0.9, z + 0.006], [to[0] + 0.35, y, z + 0.006], w, PAINT); } }
        for m in MASTS { self.h.walk.blocks.push([m[0] - 0.4, m[1] - 0.4, m[0] + 0.4, m[1] + 0.4, DOWN, DOWN + 3.0]); }
        for i in crate::bridges::MANNED { let d = crate::bridges::door(i); self.aboard([d[0] + 1.55, d[1] + 4.7], false); } self.aboard(STANDS[0], true); self.truck();
    }
}
