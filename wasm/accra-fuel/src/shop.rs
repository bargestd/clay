//! The station's shop. Its front looks along +v of its frame, u runs along it to the right as one looks at it. Behind its glass the stocked room of the
//! street's shops (src/gen/hero/build.ts shopRoomPane), which is not there; a shop one walks into has its real one within its walls, drawn from near
//! (inside.rs).
use crate::brand::BRANDS;
use crate::frame::*;
use crate::sheet;
use crate::station::*;

/// its floor over the ground, its ceiling over that, its walls' thickness, how far its way in is wide and high
pub const FLOOR: f64 = 0.1;
pub const CEILING: f64 = 2.95;
pub const WALL: f64 = 0.2;
pub const DOOR: [f64; 2] = [1.9, 2.3];
/// the glass from the floor up
pub const GLASS: f64 = 2.55;
/// where the way in's middle stands along the front
pub fn door_at(w: f64) -> f64 { if w > 9.0 { 0.0 } else { -w / 2.0 + WALL + 0.45 + DOOR[0] / 2.0 } }
/// what a pane's seller is (src/render/shopStock.ts SHOP_KINDS): provisions
const SELLS: u8 = 20;

/// the ground under a shop that stands on a slope: its lowest, and what it is in front of the way in
#[derive(Clone, Copy)]
pub struct Falls { pub low: f64, pub door: f64 }
impl<T: Out> Lay<'_, T> {
    pub fn shop(&mut self, s: &Station, k: Shop, q: Falls) {
        if k.kind == Kind::Kiosk { self.kiosk(s, k); return; }
        let (b, g) = (&BRANDS[s.c], self.g);
        let (hw, hd, f, c) = (k.w / 2.0, k.d / 2.0, g + FLOOR, g + FLOOR + CEILING);
        let top = c + 0.75;
        let wall = Paint::render(b.wall).worn(0.35 + 0.65 * s.wear);
        let open = k.kind == Kind::Open;
        let door = door_at(k.w); let foot = q.low.min(g) - 0.3;
        // steps up to the way in, where the ground lies lower than a step
        let rise = f - q.door; if k.kind != Kind::Shut && rise > 0.24 {
            let n = (rise / 0.18).ceil() as i32 - 1; self.paint(Paint::concrete(0xa3a29a).worn(0.8));
            for j in 1..=n { self.stand([door - DOOR[0] / 2.0 - 0.35, door + DOOR[0] / 2.0 + 0.35], [hd, hd + 0.34 * j as f64], [foot, f - rise * j as f64 / (n + 1) as f64]); }
        }
        // the back and the sides, down into the ground
        self.paint(wall);
        self.some([-hw, hw], [-hd, hd], [foot, top], 7);
        if !Self::DRAWN {
            // solid: a room to walk into where there is one, else a block
            self.flat([-hw, hw], [-hd, hd], top, 1.0);
            if open {
                self.flat([-hw, hw], [-hd, hd], f, 1.0);
                self.some([-hw, hw], [hd - WALL, hd], [f + DOOR[1], top], 60);
                let (l, r) = (door - DOOR[0] / 2.0, door + DOOR[0] / 2.0);
                self.some([-hw, l], [hd - WALL, hd], [foot, f + DOOR[1]], 14);
                self.some([r, hw], [hd - WALL, hd], [foot, f + DOOR[1]], 13);
                // (the walls seen from within)
                let (a, e) = (hw - WALL, hd - WALL);
                self.face(&[[-a, -e, f], [a, -e, f], [a, -e, c], [-a, -e, c]], [0.0, 1.0, 0.0]);
                for o in [-1.0, 1.0] { self.face(&[[o * a, -e, f], [o * a, e, f], [o * a, e, c], [o * a, -e, c]], [-o, 0.0, 0.0]); }
                self.inside(s, &k, f, c);
            } else { self.some([-hw, hw], [-hd, hd], [foot, top], 8); }
            return;
        }
        // the front: two piers, a plinth, a beam over the glass
        let pier = WALL + 0.15;
        self.paint(wall);
        for o in [-1.0, 1.0] { let (a, e) = (o * hw, o * (hw - pier)); self.face(&[[a.min(e), hd, foot], [a.max(e), hd, foot], [a.max(e), hd, c], [a.min(e), hd, c]], [0.0, 1.0, 0.0]); }
        self.face(&[[-hw + pier, hd, f + GLASS], [hw - pier, hd, f + GLASS], [hw - pier, hd, c], [-hw + pier, hd, c]], [0.0, 1.0, 0.0]);
        self.paint(Paint::concrete(0x9b9a93).worn(0.9));
        self.face(&[[-hw + pier, hd, foot], [hw - pier, hd, foot], [hw - pier, hd, f], [-hw + pier, hd, f]], [0.0, 1.0, 0.0]);
        // the roof behind its parapet
        self.paint(Paint::concrete(0x8f8e87).worn(0.6 + 0.4 * s.wear));
        self.flat([-hw, hw], [-hd, hd], if Self::FULL { top - 0.45 } else { top }, 1.0);
        if Self::FULL {
            self.paint(wall);
            let (a, e, z) = (hw - 0.15, hd - 0.15, top - 0.45);
            for o in [-1.0, 1.0] {
                self.face(&[[-a, o * e, z], [a, o * e, z], [a, o * e, top], [-a, o * e, top]], [0.0, -o, 0.0]);
                self.face(&[[o * a, -e, z], [o * a, e, z], [o * a, e, top], [o * a, -e, top]], [-o, 0.0, 0.0]);
                self.face(&[[-hw, o * e, top], [hw, o * e, top], [hw, o * hd, top], [-hw, o * hd, top]], [0.0, 0.0, 1.0]);
                self.face(&[[o * a, -e, top], [o * a, e, top], [o * hw, e, top], [o * hw, -e, top]], [0.0, 0.0, 1.0]);
            }
        }
        // the band its name is on: along the front and a little round each corner, a light under it
        let (z0, z1) = (c - 0.1, top + 0.06);
        self.paint(Paint::acp(b.sign).worn(0.3 + 0.6 * s.wear));
        let road = self.back_to_road(s, &k); let v0 = if road { -hd - 0.08 } else { hd - 1.2 };
        for (u, v) in [([-hw - 0.08, hw + 0.08], [hd, hd + 0.16]), ([-hw - 0.08, -hw], [v0, hd]), ([hw, hw + 0.08], [v0, hd])] { self.block(u, v, [z0, z1]); }
        if road { self.some([-hw, hw], [-hd - 0.08, -hd], [z0, z1], 52); }
        if Self::FULL {
            self.paint(Paint::lit(b.glow));
            self.some([-hw - 0.085, hw + 0.085], [hd, hd + 0.165], [z0, z0 + 0.04], 11);
            let d = sheet::shop(s.c);
            let h = 0.62f64.min((k.w - 1.0) / d.wide);
            self.sign(d, b.sign, 0.0, hd + 0.16, 1.0, (z0 + z1) / 2.0 - h / 2.0 + 0.02, h, 0.05);
            if road { let g = self.g; self.within(self.to_back(), g).sign(d, b.sign, 0.0, hd + 0.08, 1.0, (z0 + z1) / 2.0 - h / 2.0 + 0.02, h, 0.05); }
        }
        self.front(s, k, [f, f + GLASS], hw - pier, hd, door);
        if open {
            // (over the ceiling, as far as the outer walls, and in the walls: the sun's shadow is a few centimetres out at a roof's edge, and lit the tops of the walls within)
            if Self::FULL { self.paint(wall); let z = c + 0.03; self.flat([-hw + 0.02, hw - 0.02], [-hd + 0.02, hd - 0.02], z, 1.0); for o in [-1.0, 1.0] { let x = o * (hw - WALL + 0.03); self.face(&[[x, -hd + 0.02, f], [x, hd - 0.2, f], [x, hd - 0.2, z], [x, -hd + 0.02, z]], [o, 0.0, 0.0]); } }
            self.inside(s, &k, f, c);
        }
        self.round_back(s, k, top, pier, foot);
    }
    /// its frame, turned to look out of its back
    fn to_back(&self) -> Frame { Frame { o: self.f.o, u: [-self.f.u[0], -self.f.u[1]], v: [-self.f.v[0], -self.f.v[1]] } }
    /// whether the road's side of it is its back: the station's sign stands by the road
    fn back_to_road(&self, s: &Station, k: &Shop) -> bool { s.totem.map_or(false, |t| (t[0] - k.x) * self.f.v[0] + (t[1] - k.y) * self.f.v[1] < -k.d / 2.0) }
    /// what is on its walls: the painted foot all round, and behind it the door its goods come in by, the air conditioners, the vents, the pipe off the roof; its mark on one side
    fn round_back(&mut self, s: &Station, k: Shop, top: f64, pier: f64, foot: f64) {
        let (b, g, hw, hd) = (&BRANDS[s.c], self.g, k.w / 2.0, k.d / 2.0); let r = |n: u32| rand01(s.seed, 700 + n); let (z0, z1, t) = (foot, g + 0.72, 0.006);
        self.paint(Paint::render(b.foot).worn(0.5 + 0.5 * s.wear));
        self.some([-hw - t, hw + t], [-hd - t, hd + t], [z0, z1], 7);
        for o in [-1.0, 1.0] { let (a, e) = (o * hw, o * (hw - pier)); self.face(&[[a.min(e), hd + t, z0], [a.max(e), hd + t, z0], [a.max(e), hd + t, z1], [a.min(e), hd + t, z1]], [0.0, 1.0, 0.0]); }
        if !Self::FULL { return; }
        // the back: the door at one end of it, in its steel frame, a lamp over it
        let side = if r(0) < 0.5 { -1.0 } else { 1.0 }; let (u, f, v) = (side * (hw - 1.1), g + FLOOR, -hd);
        self.near(true);
        self.paint(Paint::metal(0x6f757a).worn(0.5)); self.some([u - 0.56, u + 0.56], [v - 0.05, v], [f - 0.02, f + 2.16], 23);
        self.paint(Paint::acp([0x4d5a63, 0x6b4a33, 0x39555c][(r(1) * 3.0) as usize % 3]).worn(0.4 + 0.6 * s.wear)); self.face(&[[u - 0.49, v - 0.056, f], [u + 0.49, v - 0.056, f], [u + 0.49, v - 0.056, f + 2.08], [u - 0.49, v - 0.056, f + 2.08]], [0.0, -1.0, 0.0]);
        self.paint(Paint::metal(0xb9bdc0)); self.bar([u - side * 0.36, v - 0.11, f + 0.98], [u - side * 0.36, v - 0.11, f + 1.16], 0.014, 5);
        self.paint(Paint::concrete(0x9b9a93).worn(0.9)); self.stand([u - 0.7, u + 0.7], [v - 0.75, v], [foot, f - 0.02]);
        self.paint(Paint::metal(0x5a5f63)); self.some([u - 0.11, u + 0.11], [v - 0.16, v], [f + 2.38, f + 2.52], 23); self.paint(Paint::lamp(0xfff2d0)); self.flat([u - 0.09, u + 0.09], [v - 0.14, v - 0.02], f + 2.379, -1.0);
        // (to the road it shows the company, not its pipes)
        if self.back_to_road(s, &k) { self.near(false); let h = (k.w * 0.22).min(1.9); self.within(self.to_back(), g).sign(sheet::mark(s.c), b.wall, side * 0.9, hd + 0.01, 1.0, g + 0.95, h, 0.0); return; }
        // two vents high up, towards the other end
        for j in 0..2 { let c = -side * (hw - 1.0 - 1.5 * j as f64); if (c - u).abs() < 1.1 { continue; } self.paint(Paint { rgb: 0x777c80, fin: fin::LOUVRE, e: [140, 120, 255, 160] }); self.face(&[[c - 0.35, v - 0.02, f + 2.25], [c + 0.35, v - 0.02, f + 2.25], [c + 0.35, v - 0.02, f + 2.65], [c - 0.35, v - 0.02, f + 2.65]], [0.0, -1.0, 0.0]); }
        // the air conditioners' outer halves, on brackets, their pipes going in over them
        let n = if k.w > 9.0 { 2 } else { 1 }; for j in 0..n { let c = -side * (hw - 1.1 - 1.15 * j as f64); if (c - u).abs() < 1.3 { continue; }
            self.paint(Paint::acp(0xd9dad5).worn(0.5 + 0.5 * s.wear)); self.some([c - 0.42, c + 0.42], [v - 0.44, v - 0.10], [f + 1.05, f + 1.66], 55);
            self.paint(Paint { rgb: 0x3b4044, fin: fin::LOUVRE, e: [150, 60, 255, 90] }); self.face(&[[c - 0.36, v - 0.445, f + 1.10], [c + 0.16, v - 0.445, f + 1.10], [c + 0.16, v - 0.445, f + 1.61], [c - 0.36, v - 0.445, f + 1.61]], [0.0, -1.0, 0.0]);
            self.paint(Paint::metal(0x8a8f92).worn(0.7)); for o in [-0.3, 0.3] { self.bar([c + o, v, f + 1.03], [c + o, v - 0.44, f + 1.03], 0.018, 4); }
            self.paint(Paint::acp(0xe4e3dc)); self.bar([c + 0.36, v - 0.05, f + 1.5], [c + 0.36, v - 0.05, f + 2.2], 0.025, 4); }
        // the pipe off the roof at the corner, its shoe at the foot
        let c = -side * (hw - 0.22); self.paint(Paint::acp(0xc9cac4).worn(0.8)); self.bar([c, v - 0.07, g + 0.14], [c, v - 0.07, top - 0.3], 0.05, 6); self.bar([c, v - 0.07, g + 0.16], [c, v - 0.24, g + 0.05], 0.05, 6);
        self.near(false);
        // its mark, painted on the side away from its door
        self.within(Frame { o: self.f.o, u: [-self.f.v[0] * side, -self.f.v[1] * side], v: [self.f.u[0] * side, self.f.u[1] * side] }, g).side_mark(s, hw + 0.01, k.d);
    }
    fn side_mark(&mut self, s: &Station, v: f64, wide: f64) { let h = (wide * 0.4).min(1.7); self.sign(sheet::mark(s.c), BRANDS[s.c].wall, 0.0, v, 1.0, self.g + 1.05, h, 0.0); }
    /// the glass, its aluminium and its doors; or the shutter
    fn front(&mut self, s: &Station, k: Shop, z: [f64; 2], a: f64, hd: f64, door: f64) {
        let b = &BRANDS[s.c];
        if k.kind == Kind::Shut {
            self.paint(Paint { rgb: 0x8d9196, fin: fin::LOUVRE, e: [110, 150, 255, (150.0 + 100.0 * s.wear) as u8] });
            self.face(&[[-a, hd - 0.06, z[0]], [a, hd - 0.06, z[0]], [a, hd - 0.06, z[1]], [-a, hd - 0.06, z[1]]], [0.0, 1.0, 0.0]);
            // (the sides of its recess and the underside of the beam over it)
            self.paint(Paint::render(b.wall).worn(0.35 + 0.65 * s.wear));
            for o in [-1.0, 1.0] { self.face(&[[o * a, hd - 0.06, z[0]], [o * a, hd, z[0]], [o * a, hd, z[1]], [o * a, hd - 0.06, z[1]]], [-o, 0.0, 0.0]); }
            self.flat([-a, a], [hd - 0.06, hd], z[1], -1.0);
            return;
        }
        let v = hd - 0.08;
        if Self::FULL {
            // one stocked room behind all of it. (4 in the bar's width: the near room's place, src/render/heroMaterial.ts)
            let bay = (s.seed & 31) as u8 * 4;
            let c = [[-a, v, z[0]], [a, v, z[0]], [a, v, z[1]], [-a, v, z[1]]];
            let p = Pane { c: [SELLS, 235, bay, 255], room: [(a * 20.0).min(255.0) as u8, ((z[1] - z[0]) * 20.0) as u8, (s.seed >> 5) as u8, 48 | 2 << 6], bar: if k.kind == Kind::Open { [0, 0, 0, 255] } else { [0x3b, 0x3e, 0x42, 12] } };
            let w = c.map(|q| self.f.p(q[0], q[1], q[2]));
            // (counter-clockwise from the front: u runs to the right of whoever looks at it)
            let n = normal(&w);
            let front = n[0] * self.f.v[0] + n[1] * self.f.v[1] > 0.0;
            if front { self.to.pane(&w, [0.0, 0.0, 2.0 * a, z[1] - z[0]], p); } else { self.to.pane(&[w[1], w[0], w[3], w[2]], [2.0 * a, 0.0, 0.0, z[1] - z[0]], p); }
        } else {
            self.paint(Paint::acp(0x39434b));
            let mut put = |p: f64, q: f64, lo: f64| self.face(&[[p, v, lo], [q, v, lo], [q, v, z[1]], [p, v, z[1]]], [0.0, 1.0, 0.0]);
            if k.kind != Kind::Open { put(-a, a, z[0]); return; }
            // (plainly, clear glass is its bars and the strip across it: one sees in, as one does)
            let (l, r) = (door - DOOR[0] / 2.0, door + DOOR[0] / 2.0); self.paint(Paint::metal(0xb9bdc0));
            for u in [-a + 0.03, l, r, a - 0.03] { self.some([u - 0.03, u + 0.03], [v, v + 0.06], z, 15); }
            self.some([-a, a], [v, v + 0.06], [z[0] + DOOR[1], z[0] + DOOR[1] + 0.07], 60);
            self.paint(Paint::acp(b.foot)); for (p, q) in [(-a, l), (r, a)] { for o in [-1.0, 1.0] { let y = v + 0.006 * o; self.face(&[[p, y, z[0] + 0.95], [q, y, z[0] + 0.95], [q, y, z[0] + 1.07], [p, y, z[0] + 1.07]], [0.0, o, 0.0]); } }
            return;
        }
        // its bars: one about every 1.4 m, round the doors, and along the head of the doors
        self.near(true);
        self.paint(Paint::metal(0xb9bdc0).worn(0.3));
        let (d0, d1) = (door - DOOR[0] / 2.0, door + DOOR[0] / 2.0);
        let t = 0.03;
        let mut bars = vec![-a + t, a - t, d0, d1, door];
        for (p, q) in [(-a, d0), (d1, a)] { let n = ((q - p) / 1.5).round().max(1.0) as usize; for j in 1..n { bars.push(p + (q - p) * j as f64 / n as f64); } }
        for (j, u) in bars.iter().enumerate() {
            if k.kind == Kind::Open && j == 4 { continue; }
            self.some([u - t, u + t], [v, v + 0.06], [z[0], if j == 4 { z[0] + DOOR[1] } else { z[1] }], 11);
        }
        for h in [z[0], z[1] - 0.06] { if k.kind == Kind::Open && h == z[0] { self.some([-a, d0], [v, v + 0.06], [h, h + 0.06], 24); self.some([d1, a], [v, v + 0.06], [h, h + 0.06], 24); } else { self.some([-a, a], [v, v + 0.06], [h, h + 0.06], 56); } }
        self.some([d0, d1], [v, v + 0.07], [z[0] + DOOR[1], z[0] + DOOR[1] + 0.08], 56);
        // (the doors' pulls, and a strip in the company's colour across the glass at the waist, so that nobody walks into it)
        if k.kind != Kind::Open { for o in [-1.0, 1.0] { self.bar([door + o * 0.09, v + 0.1, z[0] + 0.8], [door + o * 0.09, v + 0.1, z[0] + 1.4], 0.015, 5); } }
        self.paint(Paint::acp(b.foot));
        for (p, q) in [(-a, d0), (d1, a)] { self.face(&[[p + t, v + 0.006, z[0] + 0.95], [q - t, v + 0.006, z[0] + 0.95], [q - t, v + 0.006, z[0] + 1.07], [p + t, v + 0.006, z[0] + 1.07]], [0.0, 1.0, 0.0]); }
        self.near(false);
    }
    /// a cabin with a window one pays at
    fn kiosk(&mut self, s: &Station, k: Shop) {
        let (b, g) = (&BRANDS[s.c], self.g);
        let (hw, hd, top) = (k.w / 2.0, k.d / 2.0, g + 2.75);
        self.paint(Paint::concrete(0xa3a29b).worn(0.8));
        self.stand([-hw - 0.15, hw + 0.15], [-hd - 0.15, hd + 0.15], [g - 0.4, g + 0.12]);
        self.paint(Paint::acp(b.wall).worn(0.4 + 0.6 * s.wear));
        self.stand([-hw, hw], [-hd, hd], [g + 0.12, top]);
        self.paint(Paint::acp(b.sign).worn(0.3 + 0.6 * s.wear));
        self.block([-hw - 0.12, hw + 0.12], [-hd - 0.12, hd + 0.3], [top - 0.1, top + 0.35]);
        if !Self::DRAWN { return; }
        self.paint(Paint::acp(b.foot).worn(0.8));
        self.sides([-hw - 0.01, hw + 0.01], [-hd - 0.01, hd + 0.01], [g + 0.12, g + 0.95]);
        if !Self::FULL { return; }
        // its door behind
        self.near(true);
        let u = (hw - 0.55).min(0.35); self.paint(Paint::metal(0x7b8085).worn(0.5)); self.some([u - 0.45, u + 0.45], [-hd - 0.04, -hd], [g + 0.12, g + 2.15], 23); self.paint(Paint::acp(0x56636c).worn(0.4 + 0.6 * s.wear));
        self.face(&[[u - 0.39, -hd - 0.045, g + 0.14], [u + 0.39, -hd - 0.045, g + 0.14], [u + 0.39, -hd - 0.045, g + 2.09], [u - 0.39, -hd - 0.045, g + 2.09]], [0.0, -1.0, 0.0]);
        self.paint(Paint::metal(0xb9bdc0)); self.bar([u + 0.28, -hd - 0.09, g + 1.05], [u + 0.28, -hd - 0.09, g + 1.2], 0.014, 5);
        self.near(false);
        let d = sheet::shop(s.c);
        self.sign(d, b.sign, 0.0, hd + 0.3, 1.0, top - 0.06, 0.36f64.min((k.w - 0.1) / d.wide), 0.03);
        let (a, z) = (hw - 0.2, [g + 1.05, g + 2.15]);
        let w = [[-a, hd + 0.012, z[0]], [a, hd + 0.012, z[0]], [a, hd + 0.012, z[1]], [-a, hd + 0.012, z[1]]].map(|q| self.f.p(q[0], q[1], q[2]));
        let n = normal(&w);
        let p = Pane { c: [SELLS, 200, (s.seed & 31) as u8 * 4, 255], room: [(a * 20.0) as u8, 22, (s.seed >> 5) as u8, 48 | 2 << 6], bar: [0x3b, 0x3e, 0x42, 12] };
        if n[0] * self.f.v[0] + n[1] * self.f.v[1] > 0.0 { self.to.pane(&w, [0.0, 0.0, 2.0 * a, 1.1], p); } else { self.to.pane(&[w[1], w[0], w[3], w[2]], [2.0 * a, 0.0, 0.0, 1.1], p); }
        self.near(true);
        self.paint(Paint::metal(0xb9bdc0));
        self.some([-a - 0.05, a + 0.05], [hd, hd + 0.3], [z[0] - 0.04, z[0]], 63);
        for u in [-a - 0.02, 0.0, a + 0.02] { self.some([u - 0.02, u + 0.02], [hd, hd + 0.04], z, 11); }
        self.near(false);
    }
}
