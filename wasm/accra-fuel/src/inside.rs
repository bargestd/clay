//! What is inside a shop one walks into: its floor, walls and ceiling, the racks along the walls and down the middle, the counter by the way in. The racks are the
//! supermarket's (wasm/accra-mall racks.rs), drawn as pictures with depth (src/fuel/shelves.ts); here is where each stands, what is solid of them, and the room round
//! them. In the shop's own frame (shop.rs): its front along +v, u to the right as one looks at it from outside.
use crate::brand::BRANDS;
use crate::frame::*;
use crate::shop::{door_at, DOOR, WALL};
use crate::station::*;

/// a rack's length, and the kinds' depth and height by design (src/fuel/shelves.ts SHELVES)
pub const WIDE: f64 = 1.24;
pub const SIZES: [[f64; 2]; 8] = [[0.485, 1.96], [0.485, 1.96], [0.485, 1.96], [0.485, 1.96], [0.485, 1.96], [0.895, 2.3], [0.895, 2.3], [0.555, 0.98]];
const FRIDGE: usize = 5; const FREEZER: usize = 7;
/// room to walk in, least
const WALK: f64 = 1.1;
/// one rack: its foot's back edge (u, v), the way it faces (1 +u, 2 +v, -1 -u, -2 -v), its design
#[derive(Clone, Copy, Debug)]
pub struct Rack { pub u: f64, pub v: f64, pub way: i8, pub design: usize }
/// what a run of them stands in
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Stand { Shelf, /** two sides of shelves back to back */ Middle, Fridge, Freezer, Counter }
/// a run of them, or the counter, as one solid: along u, along v, how high, the way it faces
#[derive(Clone, Copy, Debug)]
pub struct Run { pub u: [f64; 2], pub v: [f64; 2], pub h: f64, pub stand: Stand, pub way: i8 }
#[derive(Default)]
pub struct Room { pub racks: Vec<Rack>, pub runs: Vec<Run>, /** the ceiling's lamps (u, v) */ pub lamps: Vec<[f64; 2]>, /** the side its counter is on */ pub side: f64 }

pub fn room(s: &Station, k: &Shop) -> Room {
    let (a, e) = (k.w / 2.0 - WALL, k.d / 2.0 - WALL); let (back, front) = (-e, e); let door = door_at(k.w);
    let mut o = Room { side: if door < 0.0 || rand01(s.seed, 61) < 0.5 { 1.0 } else { -1.0 }, ..Room::default() }; let c = o.side;
    let mut no = (rand01(s.seed, 62) * 5.0) as usize; let mut next = || { no += 1; no % 5 };
    // along the back: fridges, all but the piece behind the counter's end, which has shelves
    let n = (2.0 * a / WIDE).floor().max(1.0); let cold = (n * 0.6).ceil().min(4.0);
    for (from, m, chill) in [(-c, cold, true), (c, n - cold, false)] { if m < 1.0 { continue; }
        for j in 0..m as usize { let u = from * (a - WIDE * (j as f64 + 0.5)); o.racks.push(Rack { u, v: back, way: 2, design: if chill { FRIDGE + j % 2 } else { next() } }); }
        let (p, q, z) = (from * a, from * (a - WIDE * m), SIZES[if chill { FRIDGE } else { 0 }]); o.runs.push(Run { u: [p.min(q), p.max(q)], v: [back, back + z[0]], h: z[1], stand: if chill { Stand::Fridge } else { Stand::Shelf }, way: 2 }); }
    // down the sides: behind the counter as far as the glass, across from it as far as the way in
    for (x, from, to) in [(c, back + 0.95, front - 0.3), (-c, back + 1.0, if door < 0.0 { front - 1.7 } else { front - 0.5 })] {
        let m = ((to - from) / WIDE).floor().max(0.0); if m < 1.0 { continue; }
        for j in 0..m as usize { let last = x != c && j + 1 == m as usize && m > 1.0; o.racks.push(Rack { u: x * a, v: from + WIDE * (j as f64 + 0.5), way: -x as i8, design: if last { FREEZER } else { next() } }); }
        let ice = x != c && m > 1.0; let run = |f: f64, t: f64, z: [f64; 2], stand: Stand| Run { u: [(x * a).min(x * (a - z[0])), (x * a).max(x * (a - z[0]))], v: [f, t], h: z[1], stand, way: -x as i8 };
        let t = from + WIDE * (m - if ice { 1.0 } else { 0.0 }); o.runs.push(run(from, t, SIZES[0], Stand::Shelf)); if ice { o.runs.push(run(t, t + WIDE, SIZES[FREEZER], Stand::Freezer)); }
    }
    // the counter: along the side, whoever serves behind it with the shelves at their back
    let (near, far) = (c * (a - 1.95), c * (a - 1.33)); let long = (2.0 * e - 2.6).clamp(1.5, 2.6);
    o.runs.push(Run { u: [near.min(far), near.max(far)], v: [front - 0.35 - long, front - 0.35], h: 1.02, stand: Stand::Counter, way: -c as i8 });
    // down the middle: shelves back to back, as many rows as leave room to walk
    let side = a - SIZES[0][0] - WALK; let inner = a - 1.95 - WALK; let (u0, u1) = if c > 0.0 { (-side, inner) } else { (-inner, side) };
    let (v0, v1) = (back + 0.895 + WALK, front - 1.3); let deep = 2.0 * SIZES[0][0]; let m = ((u1 - u0) / WIDE).floor().min(5.0);
    let rows = if m < 1.0 { 0.0 } else { ((v1 - v0 + WALK) / (deep + WALK)).floor().max(0.0) };
    for r in 0..rows as usize {
        let v = v0 + deep / 2.0 + if rows > 1.0 { (v1 - v0 - deep) * r as f64 / (rows - 1.0) } else { (v1 - v0 - deep) / 2.0 }; let u = (u0 + u1) / 2.0 - m * WIDE / 2.0;
        for j in 0..m as usize { for way in [2i8, -2] { o.racks.push(Rack { u: u + WIDE * (j as f64 + 0.5), v, way, design: next() }); } }
        o.runs.push(Run { u: [u, u + m * WIDE], v: [v - deep / 2.0, v + deep / 2.0], h: 1.96, stand: Stand::Middle, way: 2 });
    }
    let (p, q) = ((k.w / 3.4).round().max(1.0), (k.d / 3.4).round().max(1.0));
    for i in 0..p as usize { for j in 0..q as usize { o.lamps.push([-a + 2.0 * a * (i as f64 + 0.5) / p, -e + 2.0 * e * (j as f64 + 0.5) / q]); } }
    o
}
/// the panes of its front: the middle of each one's foot along u, how wide, its foot and head over the floor
pub fn panes(k: &Shop, glass: f64) -> [[f64; 4]; 3] {
    let (a, d) = (k.w / 2.0 - WALL - 0.15, door_at(k.w)); let (l, r) = (d - DOOR[0] / 2.0, d + DOOR[0] / 2.0);
    [[(l - a) / 2.0, l + a, 0.0, glass], [(r + a) / 2.0, a - r, 0.0, glass], [d, DOOR[0], DOOR[1], glass]]
}

impl<T: Out> Lay<'_, T> {
    /// the room, from its floor `f` to its ceiling `c`
    pub fn inside(&mut self, s: &Station, k: &Shop, f: f64, c: f64) {
        let (b, room) = (&BRANDS[s.c], room(s, k)); let (a, e, hd) = (k.w / 2.0 - WALL, k.d / 2.0 - WALL, k.d / 2.0);
        // (a run's faces against a wall are nobody's to see or to walk into)
        let open = |r: &Run| 16 | (r.u[0] > 0.01 - a) as u8 | ((r.u[1] < a - 0.01) as u8) << 1 | ((r.v[0] > 0.01 - e) as u8) << 2 | 8;
        if !Self::DRAWN { for r in &room.runs { self.some(r.u, r.v, [f, f + r.h], open(r)); } return; }
        self.near(true);
        self.paint(Paint::tile(0xd9d6ce).indoors().worn(0.25 + 0.5 * s.wear)); self.flat([-a, a], [-e, hd], f, 1.0);
        self.paint(Paint::render(0xefece4).indoors()); self.flat([-a, a], [-e, hd], c, -1.0);
        for o in [-1.0, 1.0] { self.face(&[[o * a, -e, f], [o * a, hd, f], [o * a, hd, c], [o * a, -e, c]], [-o, 0.0, 0.0]); }
        self.face(&[[-a, -e, f], [a, -e, f], [a, -e, c], [-a, -e, c]], [0.0, 1.0, 0.0]);
        // (the backs of the front's piers and of the beam over the glass)
        for o in [-1.0, 1.0] { let (p, q) = (o * a, o * (a - 0.15)); self.face(&[[p.min(q), e, f], [p.max(q), e, f], [p.max(q), e, c], [p.min(q), e, c]], [0.0, -1.0, 0.0]); self.face(&[[q, e, f], [q, hd, f], [q, hd, c], [q, e, c]], [-o, 0.0, 0.0]); }
        self.face(&[[-a, e, f + 2.55], [a, e, f + 2.55], [a, e, c], [-a, e, c]], [0.0, -1.0, 0.0]); self.flat([-a, a], [e, hd], f + 2.55, -1.0);
        // a band in the company's colour along the top of the back wall
        if Self::FULL { self.paint(Paint::acp(b.foot).indoors()); self.face(&[[-a, -e + 0.008, c - 0.42], [a, -e + 0.008, c - 0.42], [a, -e + 0.008, c - 0.12], [-a, -e + 0.008, c - 0.12]], [0.0, 1.0, 0.0]); }
        self.paint(Paint::lamp(0xfdf6e8).indoors()); for l in &room.lamps { self.flat([l[0] - 0.6, l[0] + 0.6], [l[1] - 0.15, l[1] + 0.15], c - 0.008, -1.0); }
        for r in &room.runs {
            if !Self::FULL && r.stand == Stand::Counter { self.paint(Paint::acp(b.foot).indoors()); self.some(r.u, r.v, [f, f + r.h], open(r)); continue; }
            if r.stand == Stand::Counter {
                // its body in the company's colour, its foot drawn in, a top of stone over it; the till, the card machine
                let (m, n) = ((r.u[0] + r.u[1]) / 2.0, r.v[1] - 0.75); let o = room.side;
                self.paint(Paint::acp(0x26282b).indoors()); self.sides([r.u[0] + 0.05, r.u[1] - 0.05], [r.v[0] + 0.05, r.v[1] - 0.05], [f, f + 0.1]);
                self.paint(Paint::acp(b.foot).indoors().worn(0.3 * s.wear)); self.some(r.u, r.v, [f + 0.1, f + 0.98], 47);
                self.paint(Paint::concrete(0x4a4c4f).indoors()); self.block([r.u[0] - 0.03, r.u[1] + 0.03], [r.v[0] - 0.03, r.v[1] + 0.03], [f + 0.98, f + r.h]);
                let t = f + r.h; self.paint(Paint::acp(0x1d1f22).indoors());
                self.stand([m - 0.17, m + 0.17], [n - 0.2, n + 0.2], [t, t + 0.1]); self.stand([m - 0.02, m + 0.02], [n - 0.03, n + 0.03], [t + 0.1, t + 0.22]); self.stand([m - 0.015, m + 0.015], [n - 0.19, n + 0.19], [t + 0.2, t + 0.48]);
                self.paint(Paint::lit(0x9fc4e6)); let x = m + o * 0.0165; self.face(&[[x, n - 0.17, t + 0.22], [x, n + 0.17, t + 0.22], [x, n + 0.17, t + 0.46], [x, n - 0.17, t + 0.46]], [o, 0.0, 0.0]);
                self.paint(Paint::acp(0x2c3a46).indoors()); self.stand([m - o * 0.2 - 0.045, m - o * 0.2 + 0.045], [n - 0.55, n - 0.47], [t, t + 0.05]);
                continue;
            }
            self.stands(r, b.foot);
        }
        // the doors slid open behind the glass beside them: a leaf's frame on each side
        if Self::FULL { let (d, v) = (door_at(k.w), hd - 0.17); self.paint(Paint::metal(0xb9bdc0).worn(0.3));
            for o in [-1.0, 1.0] { let (p, q) = (d + o * (DOOR[0] / 2.0 - 0.06), d + o * (DOOR[0] - 0.1)); let (p, q) = (p.min(q), p.max(q)); if q > a - 0.1 || p < 0.1 - a { continue; }
                for u in [p, q - 0.05] { self.some([u, u + 0.05], [v, v + 0.04], [f + 0.02, f + DOOR[1]], 15); } for z in [f + 0.02, f + DOOR[1] - 0.06] { self.some([p + 0.05, q - 0.05], [v, v + 0.04], [z, z + 0.06], 60); } } }
        self.near(false);
    }
    /// what a run's goods stand in, a few boards as long as the run (plainly: the boards' front edges alone, the goods' pictures before them): the supermarket's own measures (wasm/accra-mall racks.rs `make`, market.rs), its goods being pictures. `own`: the
    /// company's colour
    fn stands(&mut self, r: &Run, own: u32) {
        let (wu, wv) = match r.way { 1 => ([1.0, 0.0], [0.0, 1.0]), -1 => ([-1.0, 0.0], [0.0, 1.0]), 2 => ([0.0, 1.0], [1.0, 0.0]), _ => ([0.0, -1.0], [1.0, 0.0]) };
        let (mu, mv) = ((r.u[0] + r.u[1]) / 2.0, (r.v[0] + r.v[1]) / 2.0); let side = r.way.abs() == 1; let l = if side { r.v[1] - r.v[0] } else { r.u[1] - r.u[0] } / 2.0; let deep = if side { r.u[1] - r.u[0] } else { r.v[1] - r.v[0] };
        let back = if r.stand == Stand::Middle { 0.0 } else { deep / 2.0 }; let f = self.f; let turn = |q: [f64; 2]| [f.u[0] * q[0] + f.v[0] * q[1], f.u[1] * q[0] + f.v[1] * q[1]];
        let fr = Frame { o: f.at(mu - wu[0] * back, mv - wu[1] * back), u: turn(wv), v: turn(wu) }; let z = self.g + crate::shop::FLOOR; let g = self.g; let mut s = self.within(fr, g);
        let (white, dark) = (Paint::acp(0xe9e9e5).indoors(), Paint::acp(0x25262a).indoors()); let ends = |s: &mut Lay<'_, T>, v: [f64; 2], h: f64| for o in [-1.0, 1.0] { s.stand([(o * l).min(o * (l + 0.03)), (o * l).max(o * (l + 0.03))], v, [z, z + h]); };
        match r.stand {
            Stand::Shelf | Stand::Middle => {
                let both: &[f64] = if r.stand == Stand::Middle { &[1.0, -1.0] } else { &[1.0] };
                for &o in both {
                    let v = |p: f64, q: f64| [(o * p).min(o * q), (o * p).max(o * q)]; let out = if o > 0.0 { 8 } else { 4 };
                    s.paint(dark); s.some([-l, l], v(0.0, 0.48), [z, z + 0.1], out | 16);
                    s.paint(white); let y = o * 0.02; s.face(&[[-l, y, z + 0.1], [l, y, z + 0.1], [l, y, z + 1.95], [-l, y, z + 1.95]], [0.0, o, 0.0]);
                    for k in 1..5 { let h = z + 0.1 + 0.375 * k as f64; s.some([-l, l], v(0.02, 0.40), [h - 0.034, h], if Self::FULL { out | 48 } else { out }); }
                }
                if r.stand == Stand::Middle { s.paint(white); s.flat([-l, l], [-0.02, 0.02], z + 1.95, 1.0); s.paint(Paint::acp(own).indoors()); ends(&mut s, [-0.49, 0.49], 1.98); }
            }
            Stand::Fridge => {
                s.paint(dark); s.some([-l, l], [0.0, 0.76], [z, z + 0.1], 8);
                s.paint(white); s.some([-l, l], [0.80, 0.862], [z + 0.1, z + 0.42], if Self::FULL { 28 } else { 24 }); s.flat([-l, l], [0.0, 0.80], z + 0.355, 1.0); if Self::FULL { s.flat([-l, l], [0.76, 0.862], z + 0.1, -1.0); }
                s.face(&[[-l, 0.02, z + 0.35], [l, 0.02, z + 0.35], [l, 0.02, z + 2.0], [-l, 0.02, z + 2.0]], [0.0, 1.0, 0.0]);
                for (d, h) in [(0.52, 0.80), (0.50, 1.20), (0.48, 1.58)] { s.some([-l, l], [0.02, d], [z + h - 0.034, z + h], if Self::FULL { 56 } else { 8 }); }
                if Self::FULL { s.paint(dark); s.face(&[[-l, 0.865, z + 0.24], [l, 0.865, z + 0.24], [l, 0.865, z + 0.305], [-l, 0.865, z + 0.305]], [0.0, 1.0, 0.0]); }
                s.paint(Paint::acp(own).indoors()); s.some([-l, l], [0.0, 0.80], [z + 1.98, z + 2.3], 24);
                s.paint(Paint::lamp(0xf1f8ff).indoors()); s.flat([-l, l], [0.0, 0.80], z + 1.98, -1.0);
                s.paint(white); ends(&mut s, [0.0, 0.862], 2.3);
            }
            Stand::Freezer => {
                s.paint(dark); s.some([-l, l], [0.0, 0.42], [z, z + 0.11], 8); s.some([-l, l], [0.50, 0.547], [z + 0.705, z + 0.785], 56);
                s.paint(white); s.some([-l, l], [0.455, 0.505], [z + 0.11, z + 0.89], 60); s.some([-l, l], [0.0, 0.05], [z + 0.11, z + 0.97], 24); ends(&mut s, [0.0, 0.52], 0.91);
                s.paint(Paint::acp(own).indoors()); s.face(&[[-l, 0.508, z + 0.36], [l, 0.508, z + 0.36], [l, 0.508, z + 0.60], [-l, 0.508, z + 0.60]], [0.0, 1.0, 0.0]);
            }
            Stand::Counter => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// nothing stands in anything else or in the way in, in every size of shop there is
    #[test]
    fn room_to_walk() {
        let mut s = read(&[0.0, 0.0, 0.0, 12.0, 8.0, 5.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 7.0, 0.3, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, f64::NAN, 0.0, 0.0, 0.0, 0.0, 0.0]).remove(0);
        for w in [5.4, 6.1, 6.6, 8.0, 9.0, 9.1, 10.5, 12.0, 14.0] { for d in [6.0, 7.0, 8.1, 8.7, 10.0] { for seed in 0..12 {
            s.seed = seed; let k = Shop { kind: Kind::Open, x: 0.0, y: 0.0, h: 0.0, w, d }; let r = room(&s, &k); let (a, e) = (w / 2.0 - WALL, d / 2.0 - WALL);
            for (i, p) in r.runs.iter().enumerate() {
                assert!(p.u[0] >= -a - 1e-9 && p.u[1] <= a + 1e-9 && p.v[0] >= -e - 1e-9 && p.v[1] <= e + 1e-9, "{w} {d}: {p:?} through a wall");
                for q in &r.runs[i + 1..] { let (x, y) = (p.u[1].min(q.u[1]) - p.u[0].max(q.u[0]), p.v[1].min(q.v[1]) - p.v[0].max(q.v[0])); assert!(x < 1e-6 || y < 1e-6, "{w} {d}: {p:?} in {q:?}"); }
                let (x, y) = (p.u[1].min(door_at(w) + 0.85) - p.u[0].max(door_at(w) - 0.85), e - p.v[1]); assert!(x < 0.0 || y > 1.0, "{w} {d}: {p:?} in the way in");
            }
            assert!(r.racks.len() >= 5 && r.racks.iter().any(|q| q.design == FRIDGE));
        } } }
    }
}
