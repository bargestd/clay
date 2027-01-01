//! Arrivals, under the check-in hall and in its axes (x along the building, y towards the kerb), z from its own floor: off the aircraft on a balcony, down to the passport desks, the baggage hall with
//! its four belts, customs, and out under the deck where people wait. (docs/research/airport: the plan's ground floor and the photographs.)
use crate::gallery::*;
use crate::hall::*;
use crate::moves::length;
use crate::terminal::{DOWN, LINK, UPPER};
use accra_rooms::{finish::*, shape::*};

/// the balcony, the tall hall's ceiling, the desks' low one, the baggage hall's, the deck over the greeters
const HIGH: f32 = 4.5; const TALL: f32 = 7.05; const LOW: f32 = 3.7; const CLAIM: f32 = 5.4; const UNDER: f32 = 6.0;
const FLOOR: C = [198, 195, 189]; const BAND: C = [150, 147, 142]; const LIGHT: C = [240, 240, 237];
/// where the four belts lie, and which of them run
pub const BELTS: [(f32, bool); 4] = [(39.0, false), (24.0, true), (-24.0, true), (-40.0, false)];
const BELT_Y: f32 = 2.6;

impl Build {
    /// a wall that stops one: `s` faces out of it
    pub fn solid(&mut self, s: Spot, x0: f32, x1: f32, z1: f32, c: C, f: u8) { wall(&mut self.h.solid, s, x0, x1, 0.0, z1, c, f); let m = &mut self.h.solid; wall(m, Spot { o: s.at(0.0, 0.012, 0.0), d: s.d }, x0, x1, 0.0, 0.14, BLACK, SATIN); self.block(s, (x0 + x1) / 2.0, -0.15, x1 - x0, 0.3, z1); }
    /// ropes there and back: `lanes` lanes `n` posts wide, the first line at y0, in at the far end
    pub fn ropes(&mut self, q: Spot, mid: f32, y0: f32, n: i32, lanes: i32) {
        let w = n as f32 * 1.6; for lane in 0..=lanes { let y = y0 + lane as f32 * 1.1; let gap = if lane == 0 || lane == lanes { -1 } else if lane % 2 == 1 { 0 } else { n }; for j in 0..=n { let x = mid + j as f32 * 1.6 - w / 2.0; if j != gap { self.put("post", q, x, y, 0.0); self.block(q, x, y, 0.16, 0.16, 1.0); }
            let open = j == 0 || gap == 0 && j == 1 || gap == n && j == n || lane == 0 && j == n || lane == lanes && j == 1; if !open { self.put("belt", q, x - 0.8, y, 0.0); self.block(q, x - 0.8, y, 1.6, 0.04, 1.0); } } }
    }
    /// a lit strip let into a ceiling
    pub fn strip(&mut self, x: f32, y: f32, z: f32, w: f32, d: f32) { over(&mut self.h.solid, [x - w / 2.0, y - d / 2.0, x + w / 2.0, y + d / 2.0], z - 0.005, [255, 250, 240], LAMP); }
    pub fn seat(&mut self, name: &str, s: Spot, x: f32, y: f32) { self.put(name, s, x, y, 0.0); self.block(s, x, y, 2.5, 0.7, 0.8); }

    fn landing(&mut self) {
        let (x0, x1, y0, y1) = (-33.0, 44.0, -55.0, -40.0);
        { let m = &mut self.h.solid; flat(m, [x0, y0, x1, -24.0], 0.0, FLOOR, FLAG); flat(m, [x0, -39.6, x1, -39.2], 0.004, BAND, SLAB); over(m, [x0, y0, x1, y1], TALL, LIGHT, CEILING); over(m, [x0, y1, x1, -24.0], LOW, LIGHT, CEILING); over(m, [x0, y1, x1, -35.2], TALL - 0.05, LIGHT, CEILING); wall(m, Spot { o: [0.0, y1, 0.0], d: [-1.0, 0.0] }, -x1, -x0, TALL - 0.05, TALL, LIGHT, PAINT); }
        // the outer wall: pale panels, Akwaaba over them, tall windows to the apron above
        let out = Spot { o: [0.0, y0, 0.0], d: [1.0, 0.0] }; self.solid(out, x0, x1, 3.6, PALE, PANEL); { let m = &mut self.h.solid; out.boxed(m, 5.5, 0.06, 3.6, x1 - x0, 0.12, 0.95, [15, 106, 68], SATIN); out.boxed(m, 5.5, 0.08, 3.56, x1 - x0, 0.16, 0.045, COPPER, SATIN); wall(m, out, x0, x1, 6.45, TALL, LIGHT, PAINT); for i in 0..=32 { let x = x0 + i as f32 * (x1 - x0) / 32.0; out.boxed(m, x, 0.0, 4.55, if i % 4 == 0 { 0.2 } else { 0.07 }, 0.18, 1.9, [52, 55, 60], SATIN); }  self.h.glass.quad([out.at(x1, 0.0, 4.55), out.at(x0, 0.0, 4.55), out.at(x0, 0.0, 6.45), out.at(x1, 0.0, 6.45)], GLASS, 0); }
        for x in [-22.0, 6.0, 30.0] { self.sign(out, x, 0.135, 4.07, 7.6, 0.80, 240); } for (i, x) in [-28.0f32, -10.0, 18.0].iter().enumerate() { facets(&mut self.h.solid, out, *x, 0.05, 0.6, 6.0, 2.4, (10, 4), 70 + i as i32); }
        self.solid(Spot { o: [x0, -39.5, 0.0], d: [0.0, -1.0] }, -15.5, 15.5, TALL, LIGHT, PAINT); self.solid(Spot { o: [x1, -39.5, 0.0], d: [0.0, 1.0] }, -15.5, 15.5, TALL, LIGHT, PAINT);
        facets(&mut self.h.solid, Spot { o: [x0, -47.5, 0.0], d: [0.0, -1.0] }, 0.0, 0.05, 1.0, 9.0, 5.0, (9, 5), 82);
        // ---- the balcony: dark doors in a white wall, a band of timber, a balustrade of glass
        { let m = &mut self.h.solid; flat(m, [x0, y1, x1, -35.2], HIGH, FLOOR, FLAG); flat(m, [36.8, y0, x1, y1], HIGH, FLOOR, FLAG); over(m, [36.8, y0, x1, y1], HIGH - 0.9, LIGHT, CEILING);
          let edge = Spot { o: [0.0, y1, 0.0], d: [-1.0, 0.0] }; wall(m, edge, -36.8, -x0, LOW, HIGH + 0.02, [150, 104, 62], WOOD); wall(m, Spot { o: [36.78, -47.5, 0.0], d: [0.0, 1.0] }, -7.5, 7.5, LOW - 0.1, HIGH + 0.02, [150, 104, 62], WOOD); }
        self.rail([x0, y1, HIGH], [36.8, y1, HIGH]); self.rail([36.8, y0, HIGH], [36.8, -46.5, HIGH]); self.stand([x0, y1, x1, -35.0], HIGH, HIGH, 0); self.stand([36.8, y0, x1, y1], HIGH, HIGH, 0);
        let back = Spot { o: [0.0, -35.2, HIGH], d: [-1.0, 0.0] }; self.solid(back, -x1, -x0, TALL - 0.05 - HIGH, LIGHT, PAINT);
        for i in 0..8 { let x = 25.0 - i as f32 * 8.0; let m = &mut self.h.solid; for e in [-0.5, 0.5] { back.boxed(m, -x + e, 0.02, 0.0, 0.96, 0.05, 2.3, [44, 48, 56], SATIN); back.boxed(m, -x + e * 0.24, 0.07, 0.95, 0.03, 0.05, 0.4, STEEL, CHROME); } back.boxed(m, -x, 0.03, 2.3, 2.1, 0.08, 0.1, STEEL, ANODISED); if i % 2 == 0 { self.sign(back, -x + 4.0, 0.03, 1.72, 2.4, 1.32, 256 + (i as u32 / 2) % 3); back.boxed(&mut self.h.solid, -x + 4.0, 0.01, 1.02, 2.5, 0.03, 1.4, BLACK, SATIN); } }
        for x in [-28.0, -4.0, 20.0] { self.hung(Spot { o: [x, -37.6, HIGH], d: [0.0, 1.0] }, 0.0, 2.24, 3.0, 0.40, 241, 241, TALL - 0.05 - HIGH); }
        // down: a stair and two escalators along the hall
        let foot = |y: f32| Spot { o: [36.8 - length(HIGH), y, 0.0], d: [0.0, -1.0] }; self.escalator(foot(-41.4), HIGH, false); self.escalator(foot(-43.1), HIGH, true); self.stairs(foot(-45.3), 2.2, HIGH, length(HIGH));
        self.block(HERE, 40.4, -47.5, 7.2, 15.0, LOW); { let m = &mut self.h.solid; wall(m, Spot { o: [36.8, -47.5, 0.0], d: [0.0, 1.0] }, -7.5, 7.5, 0.0, LOW, PALE, PANEL); wall(m, Spot { o: [40.4, y1, 0.0], d: [1.0, 0.0] }, -3.6, 3.6, 0.0, LOW, PALE, PANEL); }
        for i in 0..9 { for y in [-52.0, -44.6] { let x = -28.0 + i as f32 * 8.4; self.strip(x, y, TALL, 5.0, 0.22); self.lamp([x, y, TALL - 0.1], 0); } } for i in 0..13 { self.down(-30.0 + i as f32 * 6.0, -37.6, TALL - 0.05, true); }
        // ---- the desks: twelve booths two by two, the gates that read a passport by themselves, what each line is for over it
        let desk = Spot { o: [0.0, -31.0, 0.0], d: [-1.0, 0.0] }; for i in 0..12 { let x = -29.6 + i as f32 * 3.25; self.put("officer", desk, -x, 0.0, 0.0); self.block(HERE, x, -30.9, 2.2, 1.3, 1.4); self.sign(desk, -x, 0.56, 1.95, 0.34, 0.34, 310 + i); let p = Spot { o: [x, -30.1, 0.0], d: [-1.0, 0.0] }; self.put("office chair", p, 0.1, 0.0, 0.0); }
        for i in 0..6 { let x = 12.0 + i as f32 * 1.75; self.egate(desk, -x); }
        { let m = &mut self.h.solid; desk.boxed(m, -5.5, 0.9, LOW - 0.56, x1 - x0, 0.18, 0.56, NAVY, SATIN); desk.boxed(m, -5.5, 0.9, LOW - 0.6, x1 - x0, 0.22, 0.045, COPPER, SATIN); } for (x, id) in [(-26.0, 245), (-16.5, 246), (-6.6, 246), (3.2, 248), (16.4, 247), (30.0, 245)] { self.sign(desk, -x, 1.0, LOW - 0.28, 2.5, 0.5, id); }
        for (x, w) in [(9.0f32, 1.6f32), (33.0, 22.0 - 0.4)] { let a = if w > 10.0 { 22.2 } else { x - w / 2.0 }; let b = if w > 10.0 { x1 } else { x + w / 2.0 }; HERE.boxed(&mut self.h.solid, (a + b) / 2.0, -31.0, 0.0, b - a, 0.2, LOW, PALE, PANEL); self.block(HERE, (a + b) / 2.0, -31.0, b - a, 0.3, LOW); }
        self.ropes(HERE, -22.0, -38.0, 5, 3); self.ropes(HERE, -8.0, -38.0, 5, 3); self.ropes(HERE, 4.5, -38.0, 4, 3);
        for i in 0..12 { let x = -30.0 + i as f32 * 6.4; for y in [-37.6, -33.4, -27.4] { self.strip(x, y, LOW, 1.2, 0.5); self.lamp([x, y, LOW - 0.08], 2); } }
        for i in 0..6 { let x = -26.0 + i as f32 * 12.0; let m = &mut self.h.solid; HERE.boxed(m, x, -40.4, 0.0, 0.7, 0.7, LOW, PALE, GLOSS); HERE.boxed(m, x, -40.4, 0.0, 0.74, 0.74, 0.14, BLACK, SATIN); self.block(HERE, x, -40.4, 0.7, 0.7, LOW); }
        for (x, y) in [(-31.8f32, -53.8f32), (-14.0, -53.9), (13.0, -53.9), (24.6, -53.9)] { self.plant(HERE, x, y, 0.0); self.block(HERE, x, y, 0.5, 0.5, 1.2); } for x in [-4.0, 1.0, 26.6] { let s = Spot { o: [x, -53.9, 0.0], d: [1.0, 0.0] }; self.seat("seats blue", s, 0.0, 0.0); } for x in [-32.2, 34.0] { self.put("bin", HERE, x, -40.9, 0.0); }
    }

    fn claim(&mut self) {
        let (x0, x1, y0, y1) = (-55.0, 55.0, -23.6, 25.0); let n = HERE; { let m = &mut self.h.solid; flat(m, [x0, -24.0, x1, y1], 0.0, FLOOR, FLAG); over(m, [x0, y0, x1, y1], CLAIM, LIGHT, CEILING); for (x, _) in BELTS { for e in [-1.0, 1.0] { flat(m, [x + e * 6.2 - 0.3, y0 + 7.0, x + e * 6.2 + 0.3, y1 - 5.0], 0.004, BAND, SLAB); } } flat(m, [x0, -16.0, x1, -15.2], 0.004, BAND, SLAB); }
        let ways = [(-20.0f32, 9.0f32, 2.7f32, 0.0f32), (-2.0, 9.0, 2.7, 0.0), (17.0, 9.0, 2.7, 0.0)]; let inn = Spot { o: [0.0, y0, 0.0], d: [1.0, 0.0] }; pierced(&mut self.h.solid, inn, x0, x1, CLAIM, &ways, LIGHT, PAINT); let mut a = x0; for w in ways.iter().chain([&(x1 + 0.5, 1.0, 0.0, 0.0)]) { let b = (w.0 - w.1 / 2.0).min(x1); self.block(inn, (a + b) / 2.0, -0.2, b - a, 0.5, CLAIM); let other = Spot { o: [0.0, -24.0, 0.0], d: [-1.0, 0.0] }; let (p, q) = (a.max(-33.0), b.min(44.0)); if q > p { wall(&mut self.h.solid, other, -q, -p, 0.0, LOW, LIGHT, PAINT); } a = w.0 + w.1 / 2.0; }
        for w in ways { let m = &mut self.h.solid; for e in [-1.0f32, 1.0] { n.boxed(m, w.0 + e * w.1 / 2.0, -23.8, 0.0, 0.3, 0.6, 2.7, PALE, GLOSS); } n.boxed(m, w.0, -23.8, 2.65, w.1 + 0.3, 0.6, 0.12, PALE, GLOSS); wall(m, Spot { o: [0.0, -24.0, 0.0], d: [-1.0, 0.0] }, -w.0 - w.1 / 2.0, -w.0 + w.1 / 2.0, 2.7, LOW, LIGHT, PAINT); let o = Spot { o: [w.0, -24.2, 0.0], d: [-1.0, 0.0] }; self.hung(Spot { o: [w.0, -25.2, 0.0], d: [-1.0, 0.0] }, 0.0, 2.56, 3.4, 0.46, 242, 241, LOW); let _ = o; }
        // the ends: tall panels of teal triangles, four a side
        for (x, d) in [(x0, [0.0f32, -1.0f32]), (x1, [0.0, 1.0])] { let e = Spot { o: [x, (y0 + y1) / 2.0, 0.0], d }; let h = (y1 - y0) / 2.0; self.solid(e, -h, h, CLAIM, LIGHT, PAINT); for i in 0..4 { if x == x0 && (e.at((i as f32 - 1.5) * 11.4, 0.0, 0.0)[1] + 12.0).abs() < 8.3 { continue; } /* (the toilets' doors) */ facets(&mut self.h.solid, e, (i as f32 - 1.5) * 11.4, 0.05, 0.5, 4.2, 4.3, (4, 4), 90 + i + x as i32); } }
        // ---- the belts
        let kinds: [&[&str]; 4] = [&[], &["case navy", "woven bag", "case red", "duffel", "case black", "carton", "case silver", "woven bag", "case teal", "case black", "woven bag", "duffel", "case navy", "carton"], &["woven bag", "case black", "case silver", "carton", "case navy", "duffel", "woven bag", "case red", "case black"], &["case teal"]];
        for (i, &(x, runs)) in BELTS.iter().enumerate() { self.carousel([x, BELT_Y, 0.0], 3.62, 12.5, runs, kinds[i]); let num = 4 - i as u32; let m = &mut self.h.solid; n.boxed(m, x, BELT_Y, 0.0, 0.9, 5.0, 2.3, [226, 228, 228], SATIN); n.boxed(m, x, BELT_Y, 0.0, 0.96, 5.06, 0.12, BLACK, SATIN); self.block(n, x, BELT_Y, 0.96, 5.06, 2.3); for (e, g) in [(-1.0f32, 1.0f32), (1.0, 1.0), (-1.0, 2.0), (1.0, 2.0)] { let y = BELT_Y + e * (2.0 + g * 3.0); self.put("pot", Spot { o: [x, y, 0.0], d: [(g + e).cos(), (g + e).sin()] }, 0.0, 0.0, 0.0); self.block(n, x, y, 0.6, 0.6, 1.2); } let m = &mut self.h.solid; n.boxed(m, x, BELT_Y, 2.3, 0.96, 5.06, 0.05, COPPER, SATIN);
            for d in [[1.0f32, 0.0f32], [-1.0, 0.0]] { let s = Spot { o: [x, BELT_Y, 0.0], d }; let q = Spot { o: s.at(0.0, 2.52, 0.0), d }; self.sign(q, 0.0, 0.01, 1.78, 0.8, 0.8, 269 + num); let q = Spot { o: [x, if d[0] > 0.0 { BELT_Y + 13.4 } else { BELT_Y - 13.4 }, 0.0], d }; self.hung(q, 0.0, 3.15, 2.9, 1.08, 273 + num, 273 + num, CLAIM); }
            for d in [[0.0f32, 1.0f32], [0.0, -1.0]] { let s = Spot { o: [x, BELT_Y, 0.0], d }; self.sign(s, 0.0, 0.465, 1.5, 2.2, 1.21, 256 + (i as u32 + (d[1] > 0.0) as u32) % 3); }
            for y in [-6.6, 2.6, 11.8] { self.strip(x, BELT_Y + y - 2.6, CLAIM, 0.3, 7.4); } for y in [-8.0, 0.0, 8.0, 14.0] { for e in [-5.4, 5.4] { self.lamp([x + e, y, CLAIM - 0.1], 0); } } }
        for i in 0..14 { let x = -52.0 + i as f32 * 8.0; for y in [-20.4, 21.6] { self.strip(x, y, CLAIM, 4.6, 0.26); self.lamp([x, y, CLAIM - 0.1], 0); } }
        for x in [-13.0f32, -4.4, 4.4, 13.0] { for y in [-12.6, 9.0, 16.0] { self.strip(x, y, CLAIM, 4.0, 0.26); self.lamp([x, y, CLAIM - 0.1], 0); } }
        for (i, x) in [-48.6f32, -32.0, -15.6, 15.6, 31.6, 48.6].iter().enumerate() { for (j, y) in [-9.0f32, 14.4].iter().enumerate() { let m = &mut self.h.solid; turned(m, [*x, *y, 0.0], &[(CLAIM, 0.36), (0.32, 0.36), (0.30, 0.39), (0.0, 0.39)], 20, [196, 199, 202], ANODISED); turned(m, [*x, *y, 0.0], &[(0.16, 0.40), (0.0, 0.41)], 20, BLACK, SATIN); self.block(n, *x, *y, 0.76, 0.76, CLAIM); if (i + j) % 2 == 0 { self.put("bin", n, *x + 0.75, *y, 0.0); self.block(n, *x + 0.75, *y, 0.46, 0.46, 0.9); } } }
        // ---- the shops between the belts, back to the way out; a wall of triangles and seats behind them
        for (x, which) in [(-5.625, 37u32), (5.625, 48)] { self.shop(Spot { o: [x, -6.0, 0.0], d: [-1.0, 0.0] }, 11.25, 8.6, 3.7, which); }
        { let c = Spot { o: [0.0, 2.75, 0.0], d: [1.0, 0.0] }; self.solid(c, -11.25, 11.25, CLAIM, LIGHT, PAINT); wall(&mut self.h.solid, Spot { o: [0.0, -5.9, 0.0], d: [-1.0, 0.0] }, -11.25, 11.25, 3.7, CLAIM, LIGHT, PAINT); for (x, d) in [(11.25, [0.0, -1.0]), (-11.25, [0.0, 1.0])] { self.solid(Spot { o: [x, -1.625, 0.0], d }, -4.375, 4.375, CLAIM, LIGHT, PAINT); }
          facets(&mut self.h.solid, c, 0.0, 0.05, 1.1, 9.6, 3.2, (12, 4), 110); for (x, id) in [(-8.0, 256), (8.0, 258)] { self.sign(c, x, 0.04, 2.1, 4.0, 2.2, id); c.boxed(&mut self.h.solid, x, 0.015, 0.95, 4.1, 0.03, 2.3, BLACK, SATIN); } for x in [-7.8, -4.9, 4.9, 7.8] { self.seat("seats", Spot { o: [x, 3.6, 0.0], d: [1.0, 0.0] }, 0.0, 0.0); } for x in [-1.6, 1.6] { self.plant(n, x, 3.4, 0.0); self.block(n, x, 3.4, 0.5, 0.5, 1.2); } }
        for (x, y, k) in [(-31.8f32, -21.8f32, 9), (7.6, -21.8, 9), (-9.4, 22.8, 10), (30.0, -21.8, 9)] { for i in 0..k { self.put("trolley", Spot { o: [x + i as f32 * 0.24, y, 0.0], d: [0.0, 1.0] }, 0.0, 0.0, 0.0); } let w = k as f32 * 0.24; self.block(n, x + w / 2.0 - 0.12, y, w + 0.7, 0.7, 1.0); }
        for (x, y, a) in [(-33.0f32, 6.0f32, 0.3f32), (17.6, -3.0, 1.9), (31.4, 3.0, 4.4)] { self.put("trolley", Spot { o: [x, y, 0.0], d: [a.cos(), a.sin()] }, 0.0, 0.0, 0.0); self.block(n, x, y, 0.7, 0.7, 1.0); } self.put("wet floor", Spot { o: [14.0, -13.0, 0.0], d: [0.8, 0.6] }, 0.0, 0.0, 0.0); self.put("scale", Spot { o: [-48.6, 22.6, 0.0], d: [-1.0, 0.0] }, 0.0, 0.0, 0.0);
        // the wall to customs, with the offices along it
        let s = Spot { o: [0.0, y1, 0.0], d: [-1.0, 0.0] }; let gap = [(-1.5f32, 24.0f32)]; for (a, b) in [(-x1, -36.2), (-36.2, gap[0].0 - gap[0].1 / 2.0), (gap[0].0 + gap[0].1 / 2.0, 22.4), (22.4, -x0)] { let _ = (a, b); }
        wall(&mut self.h.solid, s, -x1, -x0, 3.7, CLAIM, LIGHT, PAINT); self.solid(s, -22.6, -13.0, 3.7, LIGHT, PAINT); self.solid(s, 11.0, 22.6, 3.7, LIGHT, PAINT);
        for (i, which) in [33u32, 21, 22, 0].into_iter().enumerate() { let x = [-46.9f32, -30.7, 30.7, 46.9][i]; if i == 0 { self.lost(Spot { o: [x, y1, 0.0], d: [-1.0, 0.0] }, 16.2, 7.0); continue; } self.shop(Spot { o: [x, y1, 0.0], d: [-1.0, 0.0] }, 16.2, 5.6, 3.7, which); }
        for x in [-17.5, 17.5] { self.sign(s, x, 0.04, 2.0, 3.6, 1.98, 257); s.boxed(&mut self.h.solid, x, 0.015, 0.96, 3.7, 0.03, 2.08, BLACK, SATIN); } self.hung(Spot { o: [1.5, 23.4, 0.0], d: [-1.0, 0.0] }, 0.0, 3.6, 4.2, 0.57, 244, 242, CLAIM);
    }

    fn customs(&mut self) {
        let (x0, x1, y0, y1, h) = (-11.0, 13.0, 25.0, 38.4, 3.4); { let m = &mut self.h.solid; flat(m, [x0, y0, x1, y1 + 0.1], 0.0, FLOOR, FLAG); over(m, [x0, y0, x1, y1 + 0.1], h, LIGHT, CEILING); wall(m, Spot { o: [1.0, y0, 0.0], d: [-1.0, 0.0] }, -12.0, 12.0, h, 3.7, LIGHT, PAINT); }
        let my = (y0 + y1) / 2.0; let hy = (y1 - y0) / 2.0; self.solid(Spot { o: [x0, my, 0.0], d: [0.0, -1.0] }, -hy, hy, h, LIGHT, PAINT); self.solid(Spot { o: [x1, my, 0.0], d: [0.0, 1.0] }, -hy, hy, h, LIGHT, PAINT);
        // two ways through: green, and red with its tables; each colour runs along its wall and over its opening
        { let m = &mut self.h.solid; HERE.boxed(m, 3.0, my + 0.6, 0.0, 0.24, y1 - y0 - 1.2, h, LIGHT, SATIN); for (x, d, c) in [(x0 + 0.02, [0.0f32, -1.0f32], [14u8, 122, 70]), (x1 - 0.02, [0.0, 1.0], [179, 33, 43]), (3.0 - 0.13, [0.0, 1.0], [14, 122, 70]), (3.0 + 0.13, [0.0, -1.0], [179, 33, 43])] { wall(m, Spot { o: [x, my + 0.3, 0.0], d }, -hy + 1.0, hy - 0.6, 1.0, 1.32, c, SATIN); } } self.block(HERE, 3.0, my + 0.6, 0.3, y1 - y0 - 1.2, h);
        for (a, b, c, id) in [(x0, 2.88, [14u8, 122, 70], 250u32), (3.12, x1, [179, 33, 43], 251)] { let s = Spot { o: [(a + b) / 2.0, y0 + 0.7, 0.0], d: [-1.0, 0.0] }; let w = b - a; s.boxed(&mut self.h.solid, 0.0, 0.0, 2.45, w, 0.3, h - 2.45, c, GLOSS); self.sign(s, 0.0, 0.16, 2.92, 2.3, 0.83, id); }
        for (i, y) in [29.0f32, 33.0].iter().enumerate() { let s = Spot { o: [10.4, *y, 0.0], d: [0.0, 1.0] }; let m = &mut self.h.solid; s.boxed(m, 0.0, 0.0, 0.78, 2.6, 0.9, 0.06, STEEL, ANODISED); for x in [-1.2, 1.2] { s.boxed(m, x, 0.0, 0.0, 0.06, 0.8, 0.78, STEEL, SATIN); } s.boxed(m, 0.0, 0.0, 0.2, 2.4, 0.7, 0.03, STEEL, ANODISED); self.block(s, 0.0, 0.0, 2.6, 0.9, 0.9); self.put(["duffel", "tray"][i], s, 0.5, 0.0, 0.84); }
        self.put("scanner", Spot { o: [5.0, 31.0, 0.0], d: [1.0, 0.0] }, 0.0, 0.0, 0.0); self.block(HERE, 5.0, 31.0, 1.1, 5.4, 1.5);
        for x in [-8.0, -4.0, 0.0, 5.6, 9.8] { for y in [28.0, 32.0, 36.0] { self.strip(x, y, h, 1.2, 0.4); self.lamp([x, y, h - 0.08], 2); } }
        // out: a wall of printed glass with doors that part
        let s = Spot { o: [1.0, y1, 0.0], d: [-1.0, 0.0] }; let ways = [7.0f32, -6.6]; let m = &mut self.h.solid; let mut a = -12.0; for x in [-6.6f32, 7.0, 13.6] { let b = (x - 1.6).min(12.0); if b > a { s.boxed(m, (a + b) / 2.0, 0.0, 0.0, b - a, 0.05, 2.5, [214, 226, 226], FROST); } a = x + 1.6; } s.boxed(m, 0.0, 0.0, 2.5, 24.0, 0.2, h - 2.5, LIGHT, SATIN); for x in ways { for e in [-1.62, 1.62] { s.boxed(m, x + e, 0.0, 0.0, 0.08, 0.2, 2.5, [52, 55, 60], SATIN); } }
        let mut a = -12.0; for x in [-6.6f32, 7.0, 13.6] { let b = (x - 1.6).min(12.0); self.block(s, (a + b) / 2.0, 0.0, b - a, 0.3, 3.0); a = x + 1.6; } for x in ways { self.door(Spot { o: s.at(x, 0.1, 0.0), d: s.d }, "leaf", 1.6, false); self.sign(s, x, 0.12, 2.95, 3.6, 0.48, 244); }
    }

    fn greeters(&mut self) {
        let (x0, x1, y0, y1, y2) = (-55.0, 55.0, 38.5, 60.0, 71.0); let concrete: C = [176, 173, 167]; { let m = &mut self.h.solid; flat(m, [x0, y0, x1, y1], 0.0, [138, 135, 129], CONCRETE); flat(m, [x0, y1 + 0.3, x1, y2], -0.15, [70, 70, 72], ROAD); HERE.boxed(m, 0.0, y1 + 0.15, -0.15, 110.0, 0.3, 0.15, [232, 184, 30], CONCRETE); for i in 0..18 { flat(m, [x0 + 1.0 + i as f32 * 6.2, y1 + 5.4, x0 + 4.0 + i as f32 * 6.2, y1 + 5.52], -0.146, [226, 224, 216], PAINT); } for c in [-20.0f32, 14.0] { for i in 0..9 { let x = c + i as f32 * 0.95; flat(m, [x, y1 + 0.35, x + 0.5, y2 - 0.3], -0.145, [232, 178, 26], PAINT); } }
          // the wall over the way, its foot in planting; the deep ribs of the deck
          let w = Spot { o: [0.0, y2, -0.15], d: [-1.0, 0.0] }; wall(m, w, -55.0, 55.0, 0.0, 1.5, concrete, CONCRETE); HERE.boxed(m, 0.0, y2 + 0.2, 1.3, 110.0, 0.5, 0.14, concrete, CONCRETE); over(m, [x0 - 17.0, y0, x1 + 17.0, y2 + 4.0], UNDER + 0.95, concrete, CONCRETE);
          let n = 40; for i in 0..=n { let x = x0 + (x1 - x0) * i as f32 / n as f32; HERE.boxed(m, x, (y0 + y2 + 1.0) / 2.0, UNDER, if i % 4 == 0 { 0.8 } else { 0.32 }, y2 + 1.0 - y0, 0.96, concrete, CONCRETE); } for i in 0..=12 { let y = y0 + (y2 + 1.0 - y0) * i as f32 / 12.0; HERE.boxed(m, 0.0, y, UNDER + 0.01, x1 - x0, if i % 4 == 0 { 0.8 } else { 0.32 }, 0.95, concrete, CONCRETE); } }
        self.block(HERE, 0.0, y2 + 0.1, 110.0, 0.4, 3.0); for x in [x0, x1] { let e = Spot { o: [x, 49.25, 0.0], d: if x < 0.0 { [0.0, -1.0] } else { [0.0, 1.0] } }; self.solid(e, -10.75, 10.75, UNDER + 0.95, concrete, CONCRETE); for i in 0..3 { self.put("red barrier", Spot { o: [x * 0.985, 62.2 + i as f32 * 3.0, -0.15], d: [0.0, 1.0] }, 0.0, 0.0, 0.0); } self.block(HERE, x * 0.985, 65.6, 0.6, 11.0, 2.0); }
        // the terminal's face: white over the doors, the desks for taxis, telephones, cars and coffee either side
        { let f = Spot { o: [0.0, y0, 0.0], d: [1.0, 0.0] }; wall(&mut self.h.solid, f, x0, x1, 3.7, UNDER + 0.95, LIGHT, PANEL); self.solid(f, -14.42, -10.9, 3.7, LIGHT, PANEL); self.solid(f, 12.9, 16.62, 3.7, LIGHT, PANEL); wall(&mut self.h.solid, f, -11.0, 13.0, 3.38, 3.7, LIGHT, PANEL); self.sign(f, 1.0, 0.06, 4.5, 9.5, 1.0, 240); f.boxed(&mut self.h.solid, 1.0, 0.02, 3.95, 9.7, 0.05, 1.1, [15, 106, 68], SATIN); }
        for (i, which) in [62u32, 11, 21, 33, 22, 0, 3, 27].into_iter().enumerate() { let x = if i < 4 { -50.0 + i as f32 * 10.17 } else { 21.4 + (i - 4) as f32 * 9.6 }; let w = if i < 4 { 10.17 } else { 9.6 }; self.shop(Spot { o: [x, y0 + 0.02, 0.0], d: [1.0, 0.0] }, w, 6.0, 3.7, which); }
        // columns boxed in the terminal's blues
        for i in 0..8 { for (j, y) in [46.4f32, 57.0].iter().enumerate() { let x = -46.0 + i as f32 * 13.2; let m = &mut self.h.solid; let c = [NAVY, TEAL, PALE][(i + j) % 3]; let q = HERE; q.boxed(m, x, *y, 0.0, 1.5, 1.5, 3.4, c, if c == PALE { PANEL } else { GLOSS }); q.boxed(m, x, *y, 0.0, 1.54, 1.54, 0.16, BLACK, SATIN); q.boxed(m, x, *y, 3.4, 1.56, 1.56, 0.06, COPPER, SATIN); q.boxed(m, x, *y, 3.46, 1.1, 1.1, UNDER - 3.46, concrete, CONCRETE); self.block(q, x, *y, 1.5, 1.5, UNDER);
            if j == 0 && i % 2 == 0 { self.sign(Spot { o: [x, *y + 0.76, 0.0], d: [1.0, 0.0] }, 0.0, 0.0, 2.0, 1.36, 0.75, 256 + (i as u32 / 2) % 3); } for e in [-6.6, 0.0] { let p = [x + e + 3.0, *y + 3.0, UNDER - 0.1]; HERE.boxed(&mut self.h.solid, p[0], p[1], p[2] + 0.02, 1.3, 0.18, 0.1, [255, 250, 240], LAMP); self.lamp(p, 0); } } }
        for i in 0..14 { let p = [-50.0 + i as f32 * 7.7, 41.6, UNDER - 0.1]; HERE.boxed(&mut self.h.solid, p[0], p[1], p[2] + 0.02, 1.3, 0.18, 0.1, [255, 250, 240], LAMP); self.lamp(p, 0); }
        // the rail people wait behind, the yellow wall before it, the board of what has landed
        for (a, b) in [(-13.0f32, -7.6f32), (-3.2, 4.6), (9.0, 15.0)] { let m = &mut self.h.solid; for z in [0.5, 1.0] { rod(m, [a, 48.6, z], [b, 48.6, z], 0.024, 8, STEEL, CHROME); } let k = ((b - a) / 1.5).ceil() as i32; for i in 0..=k { let x = a + (b - a) * i as f32 / k as f32; rod(m, [x, 48.6, 0.0], [x, 48.6, 1.0], 0.024, 8, STEEL, CHROME); } self.block(HERE, (a + b) / 2.0, 48.6, b - a, 0.1, 1.1); }
        for (x, id) in [(-29.6f32, 265u32), (26.6, 266)] { let s = Spot { o: [x, 51.4, 0.0], d: [-1.0, 0.0] }; s.boxed(&mut self.h.solid, 0.0, 0.0, 0.0, 6.3, 0.3, 1.8, [240, 181, 26], SATIN); self.sign(s, 0.0, 0.16, 0.95, 6.0, 1.53, id); let t = Spot { o: s.o, d: [1.0, 0.0] }; self.sign(t, 0.0, 0.16, 0.95, 6.0, 1.53, id); self.block(s, 0.0, 0.0, 6.3, 0.4, 1.8); }
        for x in [-9.0, 11.0] { self.hung(Spot { o: [x, 52.6, 0.0], d: [1.0, 0.0] }, 0.0, 3.6, 2.9, 1.58, 249, 249, UNDER); } for (x, id) in [(-19.4, 268), (20.4, 267)] { self.hung(Spot { o: [x, 45.0, 0.0], d: [-1.0, 0.0] }, 0.0, 3.4, 3.7, 0.5, id, id, UNDER); }
        for (i, x) in [-37.0f32, -23.6, -5.6, 5.6, 16.0, 33.0, 45.6].iter().enumerate() { for y in [54.0, 55.2] { let d = if y < 55.0 { [-1.0, 0.0] } else { [1.0, 0.0] }; let s = Spot { o: [*x, y, 0.0], d }; self.put("seats", s, 0.0, 0.0, 0.0); self.block(s, 0.0, 0.0, 2.5, 0.7, 0.8); } if i % 2 == 0 { self.put("bin", HERE, x + 2.0, 54.6, 0.0); self.block(HERE, x + 2.0, 54.6, 0.46, 0.46, 0.9); } }
        for i in 0..24 { let x = -52.0 + i as f32 * 4.5; if (-20.6..-11.0).contains(&x) || (13.4..23.0).contains(&x) { continue; } self.put("bollard", HERE, x, y1 - 0.4, 0.0); self.block(HERE, x, y1 - 0.4, 0.16, 0.16, 1.0); } for x in [-41.0, 39.0] { for i in 0..12 { self.put("trolley", Spot { o: [x + i as f32 * 0.24, 58.6, 0.0], d: [0.0, 1.0] }, 0.0, 0.0, 0.0); } self.block(HERE, x + 1.4, 58.6, 3.6, 0.7, 1.0); }
        for x in [-49.4, -13.0, 10.4] { let s = Spot { o: [x, 52.4, 0.0], d: [1.0, 0.0] }; self.put("trough", s, 0.0, 0.0, 0.0); for j in 0..3 { self.put("bush", s, j as f32 - 1.0, 0.0, 0.42); } self.block(s, 0.0, 0.0, 3.1, 0.6, 1.0); }
    }
}
pub fn build(level: u8) -> Hall {
    let mut b = Build::new(level, [-190.0, -56.0, 190.0, 74.0]); parts(&mut b); crate::things::more(&mut b); b.stand([-55.0, -55.0, 36.8, 60.3], 0.0, 0.0, 0); b.stand([36.8, -40.0, 55.0, 60.3], 0.0, 0.0, 0); b.stand([-55.0, 60.3, 55.0, 71.2], -0.15, -0.15, 0);
    b.landing(); b.claim(); b.customs(); b.greeters();
    let at = |x: f32, y: f32, d: [f32; 2]| Spot { o: [x, y, 0.0], d }; for (s, z) in [(at(-32.9, -46.0, [0.0, -1.0]), 6.3), (at(-14.0, -24.1, [-1.0, 0.0]), 2.6), (at(-54.9, 0.0, [0.0, -1.0]), 4.95), (at(54.9, 14.0, [0.0, 1.0]), 4.95), (at(-6.0, 24.9, [-1.0, 0.0]), 4.6), (at(8.0, 38.5, [1.0, 0.0]), 5.4)] { b.camera(s, 0.0, 0.0, z); }
    // ---- down to where it lies under departures; room for the way up; the corridor off the aircraft
    b.h.walk.blocks.extend([[-56.0, 55.0, -55.0, 72.0, 0.0, 3.0], [55.0, 55.0, 56.0, 72.0, 0.0, 3.0], [36.0, -55.25, 45.0, -55.0, HIGH, HIGH + 2.8]]); b.rail([36.8, -46.5, HIGH], [36.8, -46.25, HIGH]); b.rail([36.8, -40.45, HIGH], [36.8, -40.0, HIGH]);
    b.raise(DOWN); let [x0, y0, x1, y1] = LINK; b.carve([x0, y0 - 0.3, -1.75, x1 + 0.2, y1 + 0.3, 0.2]); b.carve([x0, y0, DOWN - 0.1, x1, y1, DOWN + 0.05]); b.carve([45.5, 45.5, DOWN + 0.01, 47.3, 47.3, -1.4]); b.carve([48.0, 51.9, DOWN + 0.01, 52.0, 53.0, -6.0]);
    b.upper(); b.gape(); b.carve([-55.6, -18.0, DOWN + 0.01, -54.4, -6.0, DOWN + 3.3]); b.toilets(Spot { o: [-55.0, -12.0, DOWN], d: [0.0, -1.0] }, 12.0, 7.4, 3.3); b.carve([-75.8, -49.9, UPPER + 0.01, -66.2, -49.1, UPPER + 2.49]); b.toilets(Spot { o: [-71.0, -49.5, UPPER], d: [-1.0, 0.0] }, 9.4, 7.0, 2.5);
    b.done()
}
#[cfg(test)]
mod tests {
    use super::*;
    /// down off the balcony, past a desk, to a belt, through customs, out to the kerb: one can walk it
    #[test]
    fn one_gets_out() { let h = build(1); let mut p = [38.2f32, -45.3, UPPER]; for to in [[26.0f32, -45.3f32], [22.0, -49.0], [7.8, -49.0], [7.8, -33.0], [8.0, -28.0], [17.0, -26.0], [17.0, -21.0], [13.5, -14.0], [13.5, 15.0], [1.5, 23.0], [-4.0, 26.5], [-5.6, 36.0], [-5.6, 42.0], [-5.4, 50.0], [-9.4, 53.6], [-9.4, 58.0]] { let mut n = 0; while (p[0] - to[0]).hypot(p[1] - to[1]) > 0.35 { let (dx, dy) = (to[0] - p[0], to[1] - p[1]); let l = dx.hypot(dy); let q = h.step(p[0], p[1], p[2], dx / l * 0.1, dy / l * 0.1, 0.28); p = [q[0], q[1], q[2]]; n += 1; assert!(n < 900, "stuck at {p:?} on the way to {to:?}"); } } assert!((p[2] - DOWN).abs() < 0.01); }
}
