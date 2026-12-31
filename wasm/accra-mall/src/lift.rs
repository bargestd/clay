//! The lift in the hall: one cabin that goes between the two levels the mall has, called by its button on either floor or sent by the board inside (30 Dec 2026, Kobina: "make the
//! elevator usable. Make it possible to enter, go, up and down the supported levels only"). A floor's own doors open only when the cabin stands behind them; the cabin's go with it.
//! The board is made here, because the one that came with the cabin was a photograph of six floors. Told in the block's own axes (cinema.rs): t into the shaft, v along its front.
//! Cost: a few sums a frame; standing with its doors shut it moves nothing and sends nothing.
use super::{cinema::{at, tv}, doors::Leaf, finish::*, fit::{Piece, X}, letters::Face, Mall, Mesh, P};
use wasm_bindgen::prelude::*;

/// the doors by the numbers their leaves have (`Leaf::shop`): a floor's, the cabin's, and the cabin itself
pub const LANDING: i32 = -20; pub const CAR_DOOR: i32 = -21; pub const CAR: i32 = -22;
// (the cinema's halls have -3 and down)
const _: () = assert!(LANDING < -3 - super::cinema::HALLS as i32);
/// what can be pressed: called from the ground and from upstairs; inside, to the ground, to the first, doors open, doors shut, the alarm
pub const CALL: usize = 0; pub const GO: usize = 2; pub const OPEN: usize = 4; pub const SHUT: usize = 5; pub const ALARM: usize = 6;
/// how fast it goes and gathers speed, how long its doors wait, how near a hand reaches
const FAST: f32 = 1.15; const GATHERS: f32 = 0.75; const WAITS: f32 = 4.5; const REACH: f32 = 1.7;
/// from the shaft's front: the floor's doors, the cabin's, its front, the cabin; half the opening
const GATE: f32 = 0.068; const DOOR: f32 = 0.101; const FRONT: f32 = 0.129; const CABIN: f32 = 0.145; const TALL: f32 = 2.1;
/// the cabin's half width and its depth inside, how high its ceiling is
const WIDE: f32 = 1.018; const DEEP: f32 = 2.0; const ROOF: f32 = 2.78;
const STEEL: [u8; 3] = [168, 171, 176]; const DARK: [u8; 3] = [22, 23, 26]; const PALE: [u8; 3] = [206, 208, 212]; const AMBER: [u8; 3] = [255, 150, 40]; const RED: [u8; 3] = [255, 70, 30];

#[derive(Default)]
pub struct Lift {
    /// the shaft (t from, t to, v from, v to) and its two levels; empty where there is none
    pub shaft: [f32; 4], pub z: [f32; 2],
    /// where the cabin's floor is, how fast it goes, the level it is on its way to
    pub at: f32, speed: f32, to: Option<usize>,
    /// what was pressed and is not answered yet: called from each floor, sent to each
    asked: [bool; 4],
    /// the doors are told to be open, for how long still; the alarm and the two door buttons' lamps, how long they burn
    open: bool, wait: f32, lamps: [f32; 3],
    /// what lights up by itself: in the cabin or on the walls
    signs: Vec<(bool, Mesh)>,
    /// what the physics was told of it last (`lift_stirs`)
    told: (f32, f32, u32),
    /// each button: its middle (inside: from the cabin's own corner), whether it goes with the cabin, how wide
    buttons: Vec<(P, bool, f32)>,
}

/// a round button of steel on a face: its rim standing out, its cap a little sunk
fn button(m: &mut Mesh, f: &Face, x: f32, y: f32, r: f32) {
    let n = 22; let p = |i: usize, r: f32, z: f32| { let a = i as f32 / n as f32 * std::f32::consts::TAU; f.at(x + a.cos() * r, y + a.sin() * r, z) };
    for i in 0..n {
        for (r0, z0, r1, z1, c, k) in [(r, 0.0, r * 0.97, 0.007, STEEL, ANODISED), (r * 0.97, 0.007, r * 0.84, 0.009, PALE, ANODISED), (r * 0.84, 0.009, r * 0.8, 0.005, DARK, SATIN)] { m.quad([p(i, r0, z0), p(i + 1, r0, z0), p(i + 1, r1, z1), p(i, r1, z1)], c, k); }
        m.tri(f.at(x, y, 0.006), p(i, r * 0.8, 0.005), p(i + 1, r * 0.8, 0.005), [92, 94, 99], ANODISED);
    }
}
/// the ring of light round a pressed one
fn halo(m: &mut Mesh, f: &Face, x: f32, y: f32, r: f32, c: [u8; 3]) {
    let n = 22; let p = |i: usize, r: f32| { let a = i as f32 / n as f32 * std::f32::consts::TAU; f.at(x + a.cos() * r, y + a.sin() * r, 0.0095) }; for i in 0..n { m.quad([p(i, r * 0.95), p(i + 1, r * 0.95), p(i + 1, r * 0.8), p(i, r * 0.8)], c, GLOWS); }
}
/// what is cut into a button or shown over a door
#[derive(Clone, Copy)]
enum Mark { G, One, Up, Down, Apart, Together, Bell }
fn mark(m: &mut Mesh, f: &Face, k: Mark, x: f32, y: f32, h: f32, z: f32, c: [u8; 3], fin: u8) {
    let mut poly = |v: &[[f32; 2]]| for i in 1..v.len() - 1 { m.tri(f.at(x + v[0][0] * h, y + v[0][1] * h, z), f.at(x + v[i][0] * h, y + v[i][1] * h, z), f.at(x + v[i + 1][0] * h, y + v[i + 1][1] * h, z), c, fin); };
    match k {
        Mark::G => {
            let q = |a: f32, r: f32| { let a = a.to_radians(); [a.cos() * r * 0.84, a.sin() * r] }; let n = 14;
            for i in 0..n { let (a, b) = (48.0 + 304.0 * i as f32 / n as f32, 48.0 + 304.0 * (i + 1) as f32 / n as f32); poly(&[q(a, 0.5), q(b, 0.5), q(b, 0.34), q(a, 0.34)]); }
            poly(&[[0.02, -0.09], [0.43, -0.09], [0.43, 0.06], [0.02, 0.06]]); poly(&[[0.29, -0.34], [0.43, -0.34], [0.43, -0.09], [0.29, -0.09]]);
        }
        Mark::One => { poly(&[[-0.02, -0.5], [0.14, -0.5], [0.14, 0.5], [-0.02, 0.5]]); poly(&[[-0.24, 0.24], [-0.02, 0.33], [-0.02, 0.5], [-0.24, 0.38]]); poly(&[[-0.22, -0.5], [-0.02, -0.5], [-0.02, -0.37], [-0.22, -0.37]]); poly(&[[0.14, -0.5], [0.34, -0.5], [0.34, -0.37], [0.14, -0.37]]); }
        Mark::Up => poly(&[[-0.45, -0.35], [0.45, -0.35], [0.0, 0.42]]), Mark::Down => poly(&[[-0.45, 0.35], [0.0, -0.42], [0.45, 0.35]]),
        Mark::Apart | Mark::Together => {
            poly(&[[-0.05, -0.5], [0.05, -0.5], [0.05, 0.5], [-0.05, 0.5]]);
            for s in [-1.0f32, 1.0] { let (a, b) = if matches!(k, Mark::Apart) { (0.62, 0.16) } else { (0.16, 0.62) }; let v = [[a * s, 0.0], [b * s, 0.36], [b * s, -0.36]]; if (s > 0.0) == (a > b) { poly(&v); } else { poly(&[v[0], v[2], v[1]]); } }
        }
        Mark::Bell => { let mut v = vec![[-0.42, -0.3], [0.42, -0.3], [0.3, -0.1]]; v.extend((0..=8).map(|i| { let a = std::f32::consts::PI * i as f32 / 8.0; [a.cos() * 0.28, 0.12 + a.sin() * 0.3] })); v.push([-0.3, -0.1]); poly(&v); poly(&[[-0.1, -0.46], [0.1, -0.46], [0.1, -0.34], [-0.1, -0.34]]); }
    }
}
/// a plate of brushed steel on a face, its edge rounded off
fn plate(m: &mut Mesh, f: &Face, w: f32, lo: f32, hi: f32) {
    let q = |i: f32, y: f32, e: f32, z: f32| f.at(i * (w * 0.5 - e), if y < 0.0 { lo + e } else { hi - e }, z); let c = [(-1.0f32, -1.0f32), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)];
    for i in 0..4 { let (a, b) = (c[i], c[(i + 1) % 4]); m.quad([q(a.0, a.1, 0.0, -0.003), q(b.0, b.1, 0.0, -0.003), q(b.0, b.1, 0.003, 0.0), q(a.0, a.1, 0.003, 0.0)], PALE, ANODISED); }
    m.quad(c.map(|a| q(a.0, a.1, 0.003, 0.0)), [148, 151, 156], ANODISED);
}
/// the dark glass that says where the cabin is
fn window(m: &mut Mesh, f: &Face, y: f32, w: f32, h: f32) { m.quad([f.at(-w * 0.5, y - h * 0.5, 0.001), f.at(w * 0.5, y - h * 0.5, 0.001), f.at(w * 0.5, y + h * 0.5, 0.001), f.at(-w * 0.5, y + h * 0.5, 0.001)], [10, 10, 12], GLOSS); }

impl Lift {
    /// all of it round a shaft whose front is at `shaft[0]`: into the shell what stands still, the doors and the cabin as leaves; `v`: the opening from, to
    pub fn make(m: &mut Mesh, leaves: &mut Vec<Leaf>, shaft: [f32; 4], v: [f32; 2], z: [f32; 2]) -> Lift {
        let mut s = Lift { shaft, z, at: z[0], signs: vec![Default::default(); 15].into_iter().enumerate().map(|(i, m): (usize, Mesh)| ((2..7).contains(&i) || i >= 11, m)).collect(), ..Lift::default() };
        let (a, mid, w) = (shaft[0], (v[0] + v[1]) * 0.5, (v[1] - v[0]) * 0.5 + 0.012); let (p, q) = (at(a, mid, 0.0), at(a, mid + 1.0, 0.0)); let d = [q[0] - p[0], q[1] - p[1]]; let q = at(a - 1.0, mid, 0.0); let out = [q[0] - p[0], q[1] - p[1]];
        let leaf = |thick: f32| { let mut l = Mesh::default(); l.block([w * 0.5 + 0.0015, 0.0, 0.01], X, w - 0.003, thick, TALL, [168, 171, 176], ANODISED); for e in [-1.0f32, 1.0] { l.block([w * 0.5, e * (thick * 0.5 + 0.0015), 0.35], X, w - 0.12, 0.003, 1.5, [186, 189, 194], ANODISED); } /* (the soft edge that meets the other's) */ l.block([0.001, 0.0, 0.01], X, 0.01, thick * 0.7, TALL, DARK, SATIN); l };
        for (k, z) in z.into_iter().enumerate() {
            for d in [d, [-d[0], -d[1]]] { leaves.push(Leaf::slide(LANDING, at(a + GATE, mid, z), d, out, w, (leaf(0.022), Mesh::default()))); }
            // (the sill they run in; the button that calls it, beside them; where it is, over them)
            m.block(at(a + 0.032, mid, z - 0.03), d, 2.0 * w, 0.11, 0.036, [140, 143, 148], ANODISED);
            let wall = |v: f32| Face { o: at(a - 0.0235, v, z), d: [-d[0], -d[1], 0.0], up: [0.0, 0.0, 1.0], out: [out[0], out[1], 0.0] };
            let f = wall(v[1] + 0.26); plate(m, &f, 0.13, 0.98, 1.24); button(m, &f, 0.0, 1.11, 0.034); let go = if k == 0 { Mark::Up } else { Mark::Down }; mark(m, &f, go, 0.0, 1.11, 0.026, 0.0066, DARK, SATIN);
            halo(&mut s.signs[CALL + k].1, &f, 0.0, 1.11, 0.034, AMBER); mark(&mut s.signs[CALL + k].1, &f, go, 0.0, 1.11, 0.026, 0.0072, AMBER, GLOWS); s.buttons.push((f.at(0.0, 1.11, 0.006), false, 0.034));
            let f = wall(mid); plate(m, &f, 0.36, 2.2, 2.35); window(m, &f, 2.275, 0.3, 0.1);
            for (i, k, x) in [(7, Mark::G, 0.05), (8, Mark::One, 0.05), (9, Mark::Up, -0.06), (10, Mark::Down, -0.06)] { mark(&mut s.signs[i].1, &f, k, x, 2.275, 0.062, 0.002, RED, GLOWS); }
        }
        // ---- the cabin's doors and its front, made about the middle of its sill: x along v, y out to the hall
        for d in [d, [-d[0], -d[1]]] { leaves.push(Leaf::slide(CAR_DOOR, at(a + DOOR, mid, s.at), d, out, w, (leaf(0.018), Mesh::default()))); }
        let mut c = Mesh::default(); let y = GATE - FRONT; let half = WIDE + 0.06;
        for e in [-1.0f32, 1.0] { c.block([e * (half + w - 0.02) * 0.5, y, 0.0], X, half - w + 0.02, 0.022, ROOF + 0.06, STEEL, ANODISED); } c.block([0.0, y, TALL - 0.02], X, 2.0 * w, 0.022, ROOF + 0.08 - TALL, STEEL, ANODISED);
        c.block([0.0, GATE - 0.12, -0.024], X, 2.0 * w, 0.05, 0.036, [140, 143, 148], ANODISED);
        c.quad([[-WIDE - 0.03, GATE - CABIN - DEEP - 0.03, 0.0125], [WIDE + 0.03, GATE - CABIN - DEEP - 0.03, 0.0125], [WIDE + 0.03, GATE - 0.095, 0.0125], [-WIDE - 0.03, GATE - 0.095, 0.0125]], [104, 99, 94], MARBLED);
        // ---- its board, on the right as one comes in: where it is, the two floors, the doors, the alarm
        let f = Face { o: [-WIDE + 0.004, GATE - CABIN - 0.391, 0.0], d: [0.0, 1.0, 0.0], up: [0.0, 0.0, 1.0], out: [1.0, 0.0, 0.0] };
        plate(&mut c, &f, 0.24, 0.95, 1.66); window(&mut c, &f, 1.585, 0.17, 0.09);
        for (i, k, x) in [(11, Mark::G, 0.032), (12, Mark::One, 0.032), (13, Mark::Up, -0.04), (14, Mark::Down, -0.04)] { mark(&mut s.signs[i].1, &f, k, x, 1.585, 0.056, 0.002, RED, GLOWS); }
        for (i, k, x, z, r, tint) in [(GO, Mark::G, 0.0, 1.32, 0.036, AMBER), (GO + 1, Mark::One, 0.0, 1.43, 0.036, AMBER), (OPEN, Mark::Apart, -0.05, 1.19, 0.029, AMBER), (SHUT, Mark::Together, 0.05, 1.19, 0.029, AMBER), (ALARM, Mark::Bell, 0.0, 1.06, 0.029, [255, 206, 40])] {
            button(&mut c, &f, x, z, r); mark(&mut c, &f, k, x, z, r * 0.92, 0.0066, DARK, SATIN); halo(&mut s.signs[i].1, &f, x, z, r, tint); mark(&mut s.signs[i].1, &f, k, x, z, r * 0.92, 0.0072, tint, GLOWS); s.buttons.push((f.at(x, z, 0.006), true, r));
        }
        let mut car = Leaf::swing(CAR, at(a + GATE, mid, s.at), d, out, 0.0, (c, Mesh::default()), false); car.o[2] = s.at; leaves.push(car);
        s
    }
    /// where the cabin's own model stands: its middle, from the shaft's front
    pub fn cabin(a: f32) -> f32 { a + CABIN + 1.036 }
    /// what stops one inside: the cabin's three walls (t, v from and to)
    pub fn walls(&self) -> [[f32; 4]; 3] { let [a, _, c, d] = self.shaft; let (m, t0, t1) = ((c + d) * 0.5, a + CABIN - 0.03, a + CABIN + DEEP); [[t0, m - WIDE, t1, m - WIDE], [t1, m - WIDE, t1, m + WIDE], [t1, m + WIDE, t0, m + WIDE]] }
    /// the shaft at (t, v)
    pub fn holds(&self, t: f32, v: f32) -> bool { let [a, b, c, d] = self.shaft; self.is() && t > a && t < b && v > c && v < d }
    /// where a button is now: the cabin's go with it
    fn spot(&self, (p, inside, _): &(P, bool, f32), car: &Leaf) -> P { if !*inside { return *p; } let e = [-car.d[1], car.d[0]]; [car.o[0] + car.d[0] * p[0] + e[0] * p[1], car.o[1] + car.d[1] * p[0] + e[1] * p[1], car.o[2] + p[2]] }
    fn is(&self) -> bool { self.z[1] > self.z[0] }
    /// the level it stands at, if it stands
    fn here(&self) -> Option<usize> { (0..2).find(|&k| self.at == self.z[k] && self.speed == 0.0) }
    /// the cabin's floor under someone at (t, v) whose feet are at `z`
    pub fn under(&self, t: f32, v: f32, z: f32) -> Option<f32> { let [a, b, c, d] = self.shaft; (self.is() && t > a + GATE && t < b && v > c && v < d && (z - self.at).abs() < 1.0).then_some(self.at) }
    fn press(&mut self, i: usize) {
        match i {
            0..=3 => { self.asked[i] = true; let k = i % 2; if i >= GO && self.here() != Some(k) { self.wait = self.wait.min(0.7); } }
            OPEN => { self.lamps[0] = 0.6; if self.here().is_some() { self.open = true; self.wait = WAITS; } }
            SHUT => { self.lamps[1] = 0.6; self.wait = 0.0; }
            _ => self.lamps[2] = 2.0,
        }
    }
    /// a step on: `gap` how far its doors are open, `between` someone stands between them. True as it arrives, or opens for who called it where it stands
    fn go(&mut self, dt: f32, gap: f32, between: bool) -> bool {
        for l in self.lamps.iter_mut() { *l = (*l - dt).max(0.0); }
        if let Some(k) = self.here() {
            if self.asked[k] || self.asked[GO + k] { self.asked[k] = false; self.asked[GO + k] = false; self.wait = WAITS; self.to = None; return !std::mem::replace(&mut self.open, true); }
            if self.open { self.wait -= dt; if between { self.wait = self.wait.max(1.2); } if self.wait <= 0.0 { self.open = false; } }
            else if gap > 0.0 { if between { self.open = true; self.wait = 1.6; } }
            else if self.asked[1 - k] || self.asked[GO + 1 - k] { self.to = Some(1 - k); self.speed = 1e-4; }
            return false;
        }
        let Some(k) = self.to else { return false; }; let left = self.z[k] - self.at; let want = left.signum() * FAST.min((2.0 * GATHERS * left.abs()).sqrt() + 0.008);
        self.speed = if want.abs() < self.speed.abs() { want } else { self.speed + (want - self.speed).clamp(-GATHERS * dt, GATHERS * dt) }; let next = self.at + self.speed * dt;
        if left.abs() < 0.0012 || (self.z[k] - next) * left <= 0.0 { self.at = self.z[k]; self.speed = 0.0; self.to = None; self.asked[k] = true; } else { self.at = next; }
        false
    }
    /// has where it is, how fast it goes or which of its door leaves bar the way changed since this was last asked
    fn stirs(&mut self, leaves: &[Leaf]) -> bool {
        let shut = leaves.iter().filter(|q| q.shop == LANDING || q.shop == CAR_DOOR).fold(1u32, |b, q| b << 1 | (q.open < q.w * 0.5) as u32);
        let now = (self.at, self.speed, shut); now != std::mem::replace(&mut self.told, now)
    }
    /// which signs burn, a bit each: as `make` has them
    fn lit(&self) -> u32 {
        if !self.is() { return 0; } let mut b = 0; for i in 0..4 { b |= (self.asked[i] as u32) << i; } for i in 0..3 { b |= ((self.lamps[i] > 0.0) as u32) << (OPEN + i); }
        let k = (self.at > (self.z[0] + self.z[1]) * 0.5) as u32; let way = self.to.map(|t| (t == 0) as u32); for i in [7, 11] { b |= 1 << (i + k); if let Some(w) = way { b |= 1 << (i + 2 + w); } } b
    }
}

impl Mall {
    /// the lift and its doors a step on, before the leaves themselves (doors.rs `doors`)
    pub(crate) fn lift_step(&mut self, dt: f32, who: &[f32]) {
        if !self.upper.lift.is() { return; }
        let gap = self.leaves.iter().find(|l| l.shop == CAR_DOOR).map_or(0.0, |l| l.open); let l = &mut self.upper.lift; let [a, _, c, d] = l.shaft; let mid = (c + d) * 0.5;
        let between = who.chunks_exact(3).any(|p| { let (t, v) = tv(p[0], p[1]); t > a - 0.3 && t < a + 0.42 && (v - mid).abs() < 0.8 && (p[2] - l.at).abs() < 1.0 });
        let rang = l.go(dt, gap, between); let (at_, open, here) = (l.at, l.open, l.here().is_some());
        for q in self.leaves.iter_mut().filter(|q| q.shop <= LANDING) { if q.shop != LANDING { q.o[2] = at_; } if q.shop != CAR { q.stay = 0.0; q.ask = if open && here && (q.o[2] - at_).abs() < 0.01 { q.w - 0.05 } else { 0.0 }; } }
        if rang { let p = at(a, mid, at_ + 2.2); self.heard_happen(super::hear::LIFT, 0.0, 1.0, p[0], p[1], p[2]); }
    }
}
#[wasm_bindgen]
impl Mall {
    /// the button someone's eye rests on within reach (east, north, up; the way they look), or -1: `CALL` on
    pub fn lift_aim(&self, x: f32, y: f32, z: f32, dx: f32, dy: f32, dz: f32) -> i32 {
        let l = &self.upper.lift; if !l.is() { return -1; } let Some(car) = self.leaves.iter().find(|q| q.shop == CAR) else { return -1; }; let mut best = (f32::MAX, -1); let (t, v) = tv(x, y); let within = l.holds(t - 0.1, v);
        for (i, b) in l.buttons.iter().enumerate() { let (_, inside, r) = b;
            // (what is on the other side of the cabin's wall is not in reach)
            if *inside != within { continue; } let p = l.spot(b, car);
            let q = [p[0] - x, p[1] - y, p[2] - z]; let along = q[0] * dx + q[1] * dy + q[2] * dz; if along < 0.0 || along > REACH { continue; }
            let off = (q[0] * q[0] + q[1] * q[1] + q[2] * q[2] - along * along).max(0.0).sqrt(); if off < r * 1.6 && off < best.0 { best = (off, i as i32); }
        }
        best.1
    }
    /// what a hand near it presses without looking for it: the call button by its doors; inside, the other floor's. -1: nothing
    pub fn lift_near(&self, x: f32, y: f32, z: f32) -> i32 {
        let l = &self.upper.lift; if !l.is() { return -1; } let (t, v) = tv(x, y); let [a, _, c, d] = l.shaft;
        if l.under(t, v, z).is_some() { return l.here().map_or(-1, |k| (GO + 1 - k) as i32); }
        if t > a || t < a - 1.7 || v < c - 0.3 || v > d + 0.5 { return -1; } (0..2).find(|&k| (z - l.z[k]).abs() < 1.2).map_or(-1, |k| (CALL + k) as i32)
    }
    pub fn lift_press(&mut self, i: usize) { if self.upper.lift.is() && i <= ALARM { self.upper.lift.press(i); if i == ALARM { if let Some(o) = self.leaves.iter().find(|q| q.shop == CAR).map(|q| q.o) { self.heard_happen(super::hear::BELL, 0.0, 1.0, o[0], o[1], o[2] + 1.5); } } } }
    /// the cabin's floor under someone who rides in it, or `z` as they gave it
    pub fn lift_floor(&self, x: f32, y: f32, z: f32) -> f32 { let (t, v) = tv(x, y); self.upper.lift.under(t, v, z).unwrap_or(z) }
    /// what lights up: how many, one's shape and whether it goes with the cabin, and which burn now
    pub fn lift_signs(&self) -> usize { self.upper.lift.signs.len() }
    pub fn lift_sign(&mut self, i: usize) -> Piece { Piece::of(std::mem::take(&mut self.upper.lift.signs[i].1)) }
    pub fn lift_sign_rides(&self, i: usize) -> bool { self.upper.lift.signs[i].0 }
    pub fn lift_lit(&self) -> u32 { self.upper.lift.lit() }
    /// has what `lift_movers` tells changed since this was last asked
    pub fn lift_stirs(&mut self) -> bool { self.upper.lift.stirs(&self.leaves) }
    /// what of it moves and stands in one's way, for the game's physics (wasm/accra-phys movers.rs MOVER_REC, the mall's place in the city added): the cabin's floor, which
    /// carries, each landing's doors and the cabin's own while they are shut
    pub fn lift_movers(&self, east: f64, north: f64, up: f64) -> Vec<f64> {
        let l = &self.upper.lift; if !l.is() { return vec![]; } let [a, _, c, d] = l.shaft; let mid = (c + d) * 0.5; let (p, q) = (at(a, mid, 0.0), at(a, mid + 1.0, 0.0)); let turn = (q[1] - p[1]).atan2(q[0] - p[0]);
        let wide = |t: i32, z: f32| self.leaves.iter().find(|q| q.shop == t && (q.o[2] - z).abs() < 0.02).map_or((0.0, 0.0), |q| (q.w, q.open));
        let mut o = Vec::with_capacity(36); let mut put = |t: f32, z: f32, h: [f32; 3], v: f32, k: f64| { let p = at(t, mid, z); o.extend([east + p[0] as f64, north + p[1] as f64, up + p[2] as f64, h[0] as f64, h[1] as f64, h[2] as f64, turn as f64, v as f64, k]); };
        let (t0, t1) = (a + GATE + 0.02, a + CABIN + DEEP); put((t0 + t1) * 0.5, l.at + 0.0125 - 0.06, [WIDE, 0.06, (t1 - t0) * 0.5], l.speed, 2.0);
        for (t, shop, z, v) in [(GATE, LANDING, l.z[0], 0.0), (GATE, LANDING, l.z[1], 0.0), (DOOR, CAR_DOOR, l.at, l.speed)] { let (w, open) = wide(shop, z); put(a + t, z + TALL * 0.5, [w, TALL * 0.5, 0.02], v, if w > 0.0 && open < w * 0.5 { 1.0 } else { 0.0 }); }
        o
    }
    /// where its cabin's floor is, and its two levels
    pub fn lift_state(&self) -> Vec<f32> { let l = &self.upper.lift; vec![l.at, l.z[0], l.z[1], l.speed, l.open as u8 as f32] }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn lift() -> (Lift, Vec<Leaf>) { let (mut m, mut v) = (Mesh::default(), vec![]); let l = Lift::make(&mut m, &mut v, [-4.6, -2.3, -12.9, -10.6], [-12.35, -11.15], [-0.4, 4.7]); (l, v) }
    /// so many seconds with its doors as they would be; true if it rang
    fn run(l: &mut Lift, gap: &mut f32, s: f32, between: bool) -> bool { let mut rang = false; for _ in 0..(s * 60.0) as usize { rang |= l.go(1.0 / 60.0, *gap, between); *gap = (*gap + if l.open { 0.014 } else { -0.007 }).clamp(0.0, 0.56); assert!(*gap == 0.0 || l.here().is_some(), "never goes with its doors open"); } rang }
    #[test]
    fn it_comes_when_called_and_goes_where_it_is_sent() {
        let (mut l, v) = lift(); let mut gap = 0.0; assert_eq!(v.len(), 7); assert_eq!(l.here(), Some(0));
        l.press(CALL + 1); assert!(run(&mut l, &mut gap, 9.0, false)); assert_eq!(l.at, 4.7); assert!(l.open);
        run(&mut l, &mut gap, 20.0, true); assert!(l.open, "held for who stands between its doors"); run(&mut l, &mut gap, 9.0, false); assert!(!l.open && gap == 0.0);
        l.press(GO); run(&mut l, &mut gap, 2.0, false); assert!(l.at < 4.7 && l.at > -0.4 && l.here().is_none()); assert!(run(&mut l, &mut gap, 7.0, false)); assert_eq!(l.at, -0.4); assert_eq!(l.lit() & 0xf, 0);
    }
    #[test]
    fn it_sets_off_and_stops_gently_at_its_two_levels_only() {
        let (mut l, _) = lift(); l.press(GO + 1); let (mut was, mut v0) = (l.at, 0.0f32); for _ in 0..600 { l.go(1.0 / 60.0, 0.0, false); let v = (l.at - was) * 60.0; assert!(v <= FAST + 0.01 && (v - v0).abs() < 0.08, "{v0} {v}"); assert!(l.at <= 4.7); was = l.at; v0 = v; } assert_eq!(l.at, 4.7);
    }
    #[test]
    fn every_button_of_the_board_can_be_looked_at() {
        let (l, v) = lift(); let car = v.iter().find(|q| q.shop == CAR).unwrap(); let e = at(-3.55, -12.1, l.at + 1.65);
        for (i, b) in l.buttons.iter().enumerate().skip(2) { let p = l.spot(b, car); let q = [p[0] - e[0], p[1] - e[1], p[2] - e[2]]; let n = q[0].hypot(q[1]).hypot(q[2]); assert!(n < REACH, "{i}: {n} m off"); }
    }
    #[test]
    fn its_board_has_the_two_floors_and_nothing_else_to_go_to() { let (l, _) = lift(); assert_eq!(l.buttons.len(), 7); assert_eq!(l.signs.len(), 15); assert!(l.signs.iter().all(|s| !s.1.idx.is_empty())); }

    #[test]
    fn the_physics_hears_of_every_door() {
        let (mut l, mut v) = lift(); l.stirs(&v); assert!(!l.stirs(&v)); assert_eq!(v.iter().filter(|q| q.shop == LANDING || q.shop == CAR_DOOR).count(), 6);
        for i in 0..v.len() { if v[i].shop != CAR { v[i].open = v[i].w; assert!(l.stirs(&v), "leaf {i}"); } }
    }
}
