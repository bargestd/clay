//! A station's row (src/fuel/row.ts writes it, this reads it) and where its islands, pumps and small things stand.
use crate::frame::Frame;

/// numbers a row before its signs, and a sign's: x, y, the way it faces (degrees), 0 entry or 1 exit
pub const HEAD: usize = 26;
pub const SIGN: usize = 4;
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Form { /** a slab with its fascia round it */ Flat, /** BoilMax's: curving up across the canopy, portals over the islands */ Arch }
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Kind { /** one walks in */ Open, /** lit and stocked behind its glass, its door shut */ Glass, /** a cashier's window */ Kiosk, /** its shutter down */ Shut }
#[derive(Clone, Copy, Debug)]
pub struct Shop { pub kind: Kind, pub x: f64, pub y: f64, /** the way its front looks */ pub h: f64, pub w: f64, pub d: f64 }
#[derive(Clone, Debug)]
pub struct Station {
    pub x: f64, pub y: f64, /** the bearing of its length */ pub h: f64, pub l: f64, pub d: f64, /** the soffit over the ground */ pub up: f64,
    pub c: usize, pub form: Form, /** islands across the depth, along the length */ pub rows: usize, pub per: usize, /** pumps an island (0: as many as it has room for) */ pub pumps: usize,
    /** the islands stand across the canopy, cars between them */ pub across: bool, pub seed: u32, /** 0 new, 1 long neglected */ pub wear: f64, pub shop: Option<Shop>,
    /** the sign by the road: x, y, the way it faces, its height */ pub totem: Option<[f64; 4]>, /** what it is without (`part`) */ pub without: u32, pub signs: Vec<[f64; 4]>,
}
/// the bits of `without`
pub mod part { pub const LIGHTS: u32 = 1; pub const HUNG: u32 = 2; pub const GUARDS: u32 = 4; pub const DRESS: u32 = 8; pub const AIR: u32 = 16; pub const NAME: u32 = 32; }

/// the rows one after another: x, y, h, L, D, H; company, form, islands across and along, pumps an island, across; seed, wear; the shop's kind (0 none),
/// x, y, h, w, d; the road sign's x (not a number: none), y, h, height; what it is without; how many signs
pub fn read(rows: &[f64]) -> Vec<Station> {
    let (mut at, mut out) = (0, Vec::new());
    while let Some(r) = rows.get(at..at + HEAD) {
        let n = r[25] as usize;
        let Some(s) = rows.get(at + HEAD..at + HEAD + n * SIGN) else { break };
        at += HEAD + n * SIGN;
        out.push(Station {
            x: r[0], y: r[1], h: r[2], l: r[3], d: r[4], up: r[5], c: (r[6] as usize).min(11), form: if r[7] == 1.0 { Form::Arch } else { Form::Flat }, rows: r[8].max(1.0) as usize, per: r[9].max(1.0) as usize, pumps: r[10] as usize,
            across: r[11] != 0.0, seed: r[12] as u32, wear: r[13].clamp(0.0, 1.0),
            shop: (r[14] > 0.0).then(|| Shop { kind: [Kind::Open, Kind::Glass, Kind::Kiosk, Kind::Shut][(r[14] as usize - 1).min(3)], x: r[15], y: r[16], h: r[17], w: r[18], d: r[19] }),
            totem: r[20].is_finite().then(|| [r[20], r[21], r[22], r[23]]), without: r[24] as u32, signs: s.as_chunks::<SIGN>().0.to_vec(),
        });
    }
    out
}

/// one pump island: its frame (u along it), how long, how far its pumps stand from its middle
#[derive(Clone, Copy, Debug)]
pub struct Island { pub f: Frame, pub len: f64, pub pumps: [f64; 2], pub n: usize }
pub const ISLAND_W: f64 = 1.25;
pub const ISLAND_H: f64 = 0.18;
/// the LS300's: 1.20 m wide, 0.61 m through, 2.10 m high
pub const PUMP: [f64; 3] = [1.20, 0.61, 2.10];
/// what stands about a station
#[derive(Clone, Copy, PartialEq, Debug)]
#[repr(u8)]
pub enum Thing { Pump = 0, /** fire point: an extinguisher on its stand and two buckets of sand */ Fire = 1, Bin = 2, /** a rack of engine oil */ Oil = 3, Cone = 4, /** the air and water post */ Air = 5 }
/// where one stands: its place, the way it faces (degrees), how high over the ground at `from` (its island's middle, where it stands on one)
#[derive(Clone, Copy, Debug)]
pub struct Place { pub what: Thing, pub x: f64, pub y: f64, pub h: f64, pub on: f64, pub from: [f64; 2] }

pub fn rand01(seed: u32, k: u32) -> f64 {
    let mut x = seed ^ k.wrapping_mul(0x9e37_79b9);
    x = (x ^ (x >> 16)).wrapping_mul(0x21f0_aaad);
    x = (x ^ (x >> 15)).wrapping_mul(0x735a_2d97);
    (x ^ (x >> 15)) as f64 / 4_294_967_296.0
}
impl Station {
    pub fn frame(&self) -> Frame { Frame::new(self.x, self.y, self.h) }
    pub fn has(&self, p: u32) -> bool { self.without & p == 0 }
    /// half its column's width
    pub fn column(&self) -> f64 { 0.26 }
    /// a station with no canopy has its islands still, as if under one
    pub fn size(&self) -> [f64; 2] { [if self.l > 0.0 { self.l } else { 8.0 * self.per as f64 }, if self.l > 0.0 { self.d } else { 7.0 * self.rows as f64 }] }
    pub fn islands(&self) -> Vec<Island> {
        let (f, [l, d]) = (self.frame(), self.size());
        let mut out = Vec::with_capacity(self.rows * self.per);
        for r in 0..self.rows { for k in 0..self.per {
            let (u, v) = (-l / 2.0 + l * (k as f64 + 0.5) / self.per as f64, -d / 2.0 + d * (r as f64 + 0.5) / self.rows as f64);
            let (q, room) = (f.at(u, v), if self.across { d / self.rows as f64 } else { l / self.per as f64 });
            let len = (room - 2.6).clamp(3.4, if self.form == Form::Arch { 5.1 } else { 7.5 });
            // (both sides of the column where there is room for a person between, else one, and the island's other end kept for the oil)
            let most = if len >= 4.6 { 2 } else { 1 };
            let n = if self.pumps > 0 { self.pumps.min(most) } else if self.form == Form::Arch { 1 } else { most };
            let out_to = (len / 2.0 - PUMP[0] / 2.0 - 0.35).min(1.75).max(self.column() + PUMP[0] / 2.0 + 0.12);
            out.push(Island { f: Frame::new(q[0], q[1], self.h + if self.across { 90.0 } else { 0.0 }), len, pumps: [out_to, -out_to], n });
        } }
        out
    }
    /// a free place on an island for a charger, the last island first: past its pump where there is but one (the oil's place), else at its end
    pub fn charger(&self) -> Option<Place> {
        let all = self.islands(); let i = all.iter().rev().find(|i| i.n == 1).or(all.last())?;
        let u = if i.n == 1 { -(self.column() + 0.55) } else { i.len / 2.0 - 0.32 };
        if i.n > 1 && i.pumps[0] + PUMP[0] / 2.0 + 0.3 > u { return None; }
        let p = i.f.at(u, 0.0); Some(Place { what: Thing::Oil, x: p[0], y: p[1], h: i.f.bearing(), on: ISLAND_H, from: i.f.o })
    }
    /// the pumps, then the small things
    /// The light its ceiling throws, for the local lights: one flood to about nine metres each way in place of each plank's lamp: x, y, over the canopy's ground
    pub fn floods(&self) -> Vec<[f64; 3]> {
        if !self.has(part::LIGHTS) { return Vec::new(); }
        let (nu, nv) = ((self.l / 9.5).round().max(1.0), (self.d / 9.5).round().max(1.0)); let f = Frame::new(self.x, self.y, self.h);
        (0..(nu * nv) as usize).map(|k| { let (i, j) = ((k % nu as usize) as f64, (k / nu as usize) as f64); let p = f.at(-self.l / 2.0 + self.l * (i + 0.5) / nu, -self.d / 2.0 + self.d * (j + 0.5) / nv); (p, [p[0], p[1], self.up - 0.05]) })
            // (not right against a column, whose side it would burn white: as far as the middle of the lane beside it)
            .map(|(p, q)| match self.islands().iter().map(|i| [p[0] - i.f.o[0], p[1] - i.f.o[1]]).find(|d| d[0].hypot(d[1]) < 3.0) { Some(_) => { let w = if self.across { f.u } else { f.v }; [p[0] + w[0] * 3.0, p[1] + w[1] * 3.0, q[2]] } None => q }).collect()
    }
    pub fn places(&self) -> Vec<Place> {
        let mut out = Vec::new();
        let isl = self.islands();
        for i in &isl { for &u in &i.pumps[..i.n] { let p = i.f.at(u, 0.0); out.push(Place { what: Thing::Pump, x: p[0], y: p[1], h: i.f.bearing() + 90.0, on: ISLAND_H, from: i.f.o }); } }
        if self.has(part::DRESS) {
            let mut put = |f: &Frame, what, u: f64, v: f64, turn: f64, on: f64| { let p = f.at(u, v); out.push(Place { what, x: p[0], y: p[1], h: f.bearing() + turn, on, from: if on > 0.0 { f.o } else { p } }); };
            for (k, i) in isl.iter().enumerate() {
                let (e, r) = (i.len / 2.0, |n: u32| rand01(self.seed, 31 * k as u32 + n));
                // the end of the island past the pumps, or its free half
                let free = if i.n == 1 { -(self.column() + 0.55) } else { -e + 0.3 };
                if i.n == 1 { put(&i.f, Thing::Oil, free, 0.0, if r(1) < 0.5 { 90.0 } else { -90.0 }, ISLAND_H); }
                if r(2) < 0.75 { put(&i.f, Thing::Bin, e - 0.28, if r(3) < 0.5 { 0.3 } else { -0.3 }, 90.0 * (r(4) * 4.0).floor(), ISLAND_H); }
                if k % 2 == 0 { put(&i.f, Thing::Fire, -e + 0.24, 0.0, 180.0, ISLAND_H); }
                if r(5) < 0.22 { put(&i.f, Thing::Cone, (r(6) - 0.5) * 2.0 * e + e.copysign(r(7) - 0.5) + 0.9f64.copysign(r(7) - 0.5), (r(8) - 0.5) * 0.9, 360.0 * r(9), 0.0); }
            }
        }
        // (the air and water by the shop's side, where there is one)
        if let Some(s) = self.shop.filter(|s| self.has(part::AIR) && s.kind != Kind::Kiosk) {
            let f = Frame::new(s.x, s.y, s.h - 90.0); let side = if rand01(self.seed, 7) < 0.5 { 1.0 } else { -1.0 }; let p = f.at(side * (s.w / 2.0 + 0.9), s.d / 2.0 - 0.4);
            out.push(Place { what: Thing::Air, x: p[0], y: p[1], h: s.h, on: 0.0, from: p });
        }
        out
    }
}
