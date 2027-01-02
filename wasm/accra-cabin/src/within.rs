//! Where a corner of an inside has to be to stay within its body: held in from the skin beside it, and from the skin ahead of it. lib.rs `tuck` moves what stands out, and the dash's corners together (`eased`).
use crate::fit::*;
use crate::mesh::*;
use accra_bounce::bvh::Scene;

const IN: f32 = 0.012;
/// what stands out further than this does so for a reason of its own
pub const MOST: f32 = 0.32;
const BY: f32 = 0.05;

pub struct Within<'a> { pub body: &'a Body, pub f: &'a Fit }
/// how far back, in from the side and down a corner goes that stands out ahead (one of them, or none)
#[derive(Clone, Copy, Default)]
pub struct Ahead { pub back: f32, pub aside: f32, pub lower: f32 }

/// The skin: the first face met on the way out that is seen from its back.
/// (`face`: how squarely it must be met. A windscreen's corner lies along the ray to the side: millimetres of depth were a third of a metre that way, and the pillar's lining hung across the glass)
fn skin(s: &Scene, o: V, d: V, face: f32) -> f32 { let (mut o, mut z) = (o, 0.0); for _ in 0..16 { let Some(h) = s.hit(o, d, 2.5, 0, false) else { break }; z += h.t; let n = s.face[h.tri as usize].0; if dot(n, d) > face * dot(n, n).sqrt() { return z; } o = mad(o, d, h.t + 1e-4); z += 1e-4; } f32::MAX }

impl Within<'_> {
    // (what lies against a pane comes right up to it, or a slit is left along the window's foot)
    fn one(&self, o: V, d: V) -> f32 { (skin(&self.body.solid, o, d, 0.02) - IN).min(skin(&self.body.glass, o, d, if d[2].abs() > 0.9 { 0.3 } else { 0.02 }) - 0.003) }
    /// (a crack between the glass and the roof or the wing lets a ray out: the skin on either side of it, then)
    pub fn out(&self, o: V, d: V, a: usize, b: usize) -> f32 { let x = self.one(o, d); if x < 9.0 { return x; } let mut x = f32::MAX; for (k, by) in [(a, BY), (a, -BY), (b, BY), (b, -BY), (a, 2.0 * BY), (a, -2.0 * BY)] { let mut q = o; q[k] += by; x = x.min(self.one(q, d)); } x }
    /// how far a corner well to a side stands out of the skin beside it (less than nothing: within it)
    pub fn beside(&self, p: V, st: &St) -> Option<f32> {
        let f = self.f; let from = 0.45 * f.half; if p[2].abs() < from + 0.05 { return None; }
        let s = p[2].signum(); let (o, d) = ([p[0], p[1], from * s], [1e-4, 1e-4, s]);
        // (a door's panel by its own door, seen from outside, and its glass: the Range Rover has an old lining 30 cm in, and its panel was pressed in behind that)
        let own = f.doors.iter().find(|q| q.panel + 1 == st.panel && q.side == s).and_then(|q| q.out(p[0], p[1]).or_else(|| [(BY, 0.0), (-BY, 0.0), (0.0, BY), (0.0, -BY)].iter().filter_map(|b| q.out(p[0] + b.0, p[1] + b.1)).reduce(f32::min)));
        let far = match own { Some(z) => (z - IN).min(from + skin(&self.body.glass, o, d, 0.3) - 0.003), None => from + self.out(o, d, 0, 1) };
        (far < 9.0).then(|| p[2].abs() - far)
    }
    /// out in front of the windscreen: the sky is over it, or the pane is met squarely on the way to it (a police van's guard hangs over the corner)
    fn open(&self, p: V) -> bool { let d = [1e-4, 1.0, 1e-4]; let from = self.f.hip[0] + 0.25; skin(&self.body.solid, p, d, 0.02).min(skin(&self.body.glass, p, d, 0.02)) > 9.0 || from + skin(&self.body.glass, [from, p[1], p[2]], [1.0, 1e-4, 1e-4], 0.3) - 0.003 < p[0] }
    /// a corner ahead of the seats, from the skin ahead of it
    pub fn ahead(&self, p: V, st: &St) -> Ahead {
        let f = self.f; let stays = Ahead::default(); let from = f.hip[0] + 0.25; if st.when == 2 || p[1] < f.belt - 0.25 || p[0] < from + 0.1 { return stays; }
        let x = p[0] - (from + self.out([from, p[1], p[2]], [1.0, 1e-4, 1e-4], 1, 2));
        if !(x > 0.0 && x < MOST) { return stays; }
        // (by the shorter way: a corner at the dash's end, right as it was to the side, met the door's window frame ahead of it, and the Golf's went back a third of a metre, as a flap
        // over the door's top at each end: Kobina, 2 Jan 2027, "where from this weird shape". One with the sky over it is out in front of the windscreen, whatever is beside it, as the
        // DB11's was: back, or in, by the least that brings it under the glass. The dash and the doors' panels alone: a pillar's lining does belong behind what is ahead of it)
        match if st.part == DASH.part || st.panel > 0 { self.beside(p, st) } else { None } { Some(z) if z <= x => {
            // (in from the side first, by what it stands out there, and from that place: a van's stood out both ways, and was still before the glass)
            let s = p[2].signum();
            // (a door's panel no higher than a thumb over the window's foot there: the police saloon's front corner stood up past the pillar's)
            if st.panel > 0 { return Ahead { lower: (p[1] - f.belt - 0.03).max(0.0), ..stays }; }
            let p = [p[0], p[1], p[2] - s * z.max(0.0)]; if !self.open(p) { return stays; }
            (1..=(x / 0.005) as i32).map(|k| k as f32 * 0.005).find_map(|d| if !self.open([p[0] - d, p[1], p[2]]) { Some(Ahead { back: d, ..stays }) } else if d < 0.10 && !self.open([p[0], p[1], p[2] - s * d]) { Some(Ahead { aside: s * (d + z.max(0.0)), ..stays }) } else { None }).unwrap_or(stays)
        } _ => Ahead { back: x, ..stays } }
    }
}

/// What each of these places moves, when one that has to move takes those round it along, less the further off they are: no two of them pass each other, so nothing folds or goes through what
/// it lies against. (Each moved by its own need alone, the dash's ends were torn edges with pieces standing out of them: 2 Jan 2027)
pub fn eased(at: &[V], by: &mut [f32]) {
    const SLOPE: f32 = 0.6;
    let need: Vec<(V, f32)> = at.iter().zip(by.iter()).filter(|(_, b)| **b > 0.0).map(|(p, b)| (*p, *b)).collect();
    for (p, b) in at.iter().zip(by.iter_mut()) { for (q, n) in &need { if (p[2] > 0.0) == (q[2] > 0.0) { let d = sub(*p, *q); *b = b.max(n - SLOPE * dot(d, d).sqrt()); } } }
}
