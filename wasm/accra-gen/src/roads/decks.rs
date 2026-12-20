//! A chunk's elevated roads (src/gen/roads.ts buildRoadBase; Rust since 20 Dec 2026, bit for bit: tools/terrain/
//! portcheck.mjs): the pipeline's bridge records made into decks (accra_ground::deck), those under a placed structure or
//! replaced by the bridges (src/bridges) left out, resolved against each other, built, then their expansion joints.
use super::drains::Drains;
use super::mesh::{Batch, Decal};
use super::on_border;
use super::poly::{box_of, Areas};
use crate::walls::hyp;
use accra_ground::deck::{resolve, Deck, Env, Make};
use accra_ground::drape::On;

/// the pipeline's heights are this much over the deck as built (roadKinds.ts DECK_DROP)
const DECK_DROP: f64 = 0.1;

/// where a chunk's decks stand: the ground as drawn, the carriageways below, the chunk's border where they are cut
pub struct Place<'a> { pub on: &'a On<'a>, pub roads: &'a Areas, pub b: [f64; 4], pub railed: bool }
impl Env for Place<'_> {
    fn ground(&self, x: f64, y: f64) -> f64 { self.on.h(x, y) }
    fn in_road(&self, x: f64, y: f64) -> bool { self.roads.at(x, y, -1.0) }
    fn cut(&self, x: f64, y: f64) -> bool { on_border(&self.b, x, y, x, y) }
    fn railed(&self) -> bool { self.railed }
}

/// a placed structure's zone (src/roads/structures.ts): decks no wider than `w` whose middle lies inside are left out, or
/// (`touch`) any with a point inside
struct Zone { ring: Vec<f64>, w: f64, touch: bool, bb: [f64; 4] }
impl Zone {
    fn holds(&self, x: f64, y: f64) -> bool {
        if x < self.bb[0] || x > self.bb[2] || y < self.bb[1] || y > self.bb[3] { return false; }
        let mut inside = false;
        let n = self.ring.len();
        let (mut xj, mut yj) = (self.ring[n - 2], self.ring[n - 1]);
        for q in self.ring.chunks_exact(2) {
            if (q[1] > y) != (yj > y) && x < ((xj - q[0]) * (y - q[1])) / (yj - q[1]) + q[0] { inside = !inside; }
            (xj, yj) = (q[0], q[1]);
        }
        inside
    }
}
#[derive(Default)]
pub struct Zones(Vec<Zone>);
impl Zones {
    /// each: the widest deck it takes, whether a touch is enough, how many points, then x and y each
    pub fn new(a: &[f64]) -> Zones {
        let (mut k, mut z) = (0, Vec::new());
        while k < a.len() {
            let n = a[k + 2] as usize;
            let ring = a[k + 3..k + 3 + 2 * n].to_vec();
            if n > 0 { z.push(Zone { bb: box_of(&ring), ring, w: a[k], touch: a[k + 1] != 0.0 }); }
            k += 3 + 2 * n;
        }
        Zones(z)
    }
    /// whether a deck `w` m wide along `p` (four numbers a point, x and y first; q the pack's quantum and (ox, oy) the
    /// chunk's centre they are counted from) is under one
    fn take(&self, p: &[f64], w: f64, [ox, oy, q]: [f64; 3]) -> bool {
        let n = p.len() / 4;
        if self.0.is_empty() || n < 2 { return false; }
        let at = |i: usize| (ox + p[4 * i] * q, oy + p[4 * i + 1] * q);
        // the deck's middle by length
        let mut total = 0.0;
        for i in 1..n { total += hyp(p[4 * i] - p[4 * i - 4], p[4 * i + 1] - p[4 * i - 3]) * q; }
        let (mut acc, (mut mx, mut my)) = (0.0, at(0));
        for i in 1..n {
            let ((ax, ay), (bx, by)) = (at(i - 1), at(i));
            let l = hyp(bx - ax, by - ay);
            if acc + l >= total / 2.0 && l > 0.0 {
                let f = (total / 2.0 - acc) / l;
                mx = ax + (bx - ax) * f;
                my = ay + (by - ay) * f;
                break;
            }
            acc += l;
        }
        self.0.iter().any(|z| w <= z.w && (z.holds(mx, my) || (z.touch && (0..n).any(|i| { let (x, y) = at(i); z.holds(x, y) }))))
    }
}

/// `n` records in `a`, each its number, width (dm), kind, layer, lanes (128: one-way), points, then a point's x and y (as
/// the pack has them, `o`: the chunk's centre and the quantum), height and flags. `replaced`: the bridges stand for every
/// deck on piers or fill that no structure stands on; `all`: those under a structure kept (the game's collision). Over an
/// open drain a deck goes into `up`, drawn before the drains' mask.
#[allow(clippy::too_many_arguments)]
pub fn decks(env: &Place, a: &[f64], n: usize, o: [f64; 3], zones: &Zones, replaced: bool, all: bool, drain: &Drains, solid: &mut Batch, up: &mut Batch, dec: &mut Decal) {
    let (mut ds, mut line, mut k) = (Vec::new(), Vec::new(), 0);
    for _ in 0..n {
        let h = &a[k..k + 6];
        let (w, kind, lanes, m) = (h[1] / 10.0, h[2], h[4] as u32, h[5] as usize);
        let p = &a[k + 6..k + 6 + 4 * m];
        k += 6 + 4 * m;
        let zoned = zones.take(p, w, o);
        if (replaced && kind <= 1.0 && !zoned) || (zoned && !all) || m < 2 { continue; }
        // the pipeline sets decks on this same ground (pipeline drape.py): its heights are used as they are, absolute, so
        // between two points the deck runs straight, as the lanes on it do (traffic.bin), instead of following every dip
        // of the ground under it (a stream's carved bed, a cutting); it meets the ground roads a couple of centimetres
        // above them where it comes down (Deck::new keeps it there)
        line.clear();
        line.extend(p.chunks_exact(4).map(|q| (o[0] + q[0] * o[2], o[1] + q[1] * o[2], q[2] - DECK_DROP, q[3] as u8)));
        let make = Make { k: h[0], w, span: kind == 0.0, bare: kind == 2.0, layer: h[3] as u8, lanes: (lanes & 127) as f64, oneway: lanes & 128 != 0, abs: true, ..Default::default() };
        ds.extend(Deck::new(make, &line, env));
    }
    resolve(&mut ds);
    for d in &ds {
        let (x, y, hw) = d.line();
        let over = x.iter().zip(y).any(|(x, y)| drain.over(*x, *y, hw));
        d.build(env, if over { up } else { solid }, dec);
    }
    // (the expansion joints over every deck's paint: a ramp's lines running onto a wider deck stop at its joint)
    for d in &ds { d.joints(env, dec); }
}
