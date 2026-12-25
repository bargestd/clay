//! What the people at a stand sit on and at (Kobina, 24 Dec 2026: the beach's one way of sitting, the sellers who stood beside
//! their stools). A stand's chairs and tables are its recipe's pieces, each a little out of its place by the stand's seed, some
//! of them not there: so where somebody sits is asked of the piece itself, here, when the page tells the simulation of the
//! stands round the player (`crowd`), and never a frame. How each kind of seat is sat on is told by tools/trade/seats.py.
use super::*;

#[derive(Clone, Copy, Debug, Default)]
pub struct Place {
    /// which of its recipe's pieces
    pub piece: usize,
    pub table: bool,
    /// half its width and its depth, how high its top is
    pub half: [f32; 2],
    pub top: f32,
    /// where the hip joints are over it, behind its middle (its own z: its back is there), and how much room the
    /// shoulders have behind those before its back (0: it has none; below 0: that much, and it has arms)
    pub hip: f32,
    pub back: f32,
}

impl Place {
    /// (`q[0]` is the recipe)
    pub fn from(q: &[f32]) -> Place {
        Place { piece: q[1] as usize, table: q[2] > 0.5, half: [q[3], q[4]], top: q[5], hip: q[6], back: q[7] }
    }
}

/// somebody's seat in a stand: the place in the stand's own frame (m, as large as the stand is), the way they face (degrees,
/// as the recipe tells it: 0 the way its front looks), and what the simulation asks of it (accra-sim sit.rs Seat)
pub struct Seated {
    pub x: f32,
    pub z: f32,
    pub faces: f32,
    pub seat: [f32; 4],
}

impl Seated {
    /// its heights told over the stand's foot, told over the person's own (`floor`: that one over the stand's)
    pub fn over(&self, floor: f32) -> [f32; 4] {
        let [h, back, top, off] = self.seat;
        [h - floor, back, if top > 0.0 { top - floor } else { 0.0 }, off]
    }
}

/// a seat this narrow is one person's: they sit in the middle of it
const ONE: f32 = 0.4;
/// a table further off than this is not theirs
const FAR: f32 = 1.2;

impl Trade {
    /// the seat of the one whose place in the recipe is (x, z): the highest thing to sit on there that this stand has (the
    /// cushion on a bench), and the table before it
    pub(crate) fn seat_of(&self, s: &Stand, x: f32, z: f32) -> Option<Seated> {
        let (r, list) = (&self.recipes[s.recipe], self.seats.get(s.recipe)?);
        let there = |q: &Place| {
            let p = &self.pieces[r.first + q.piece];
            has(p, s, q.piece).then_some(p)
        };
        // (where the piece is, in the stand's own frame: as piece_at has it, the stand's heading and its slope left out)
        let still = Stand { x: 0.0, y: 0.0, z: 0.0, sin: 0.0, cos: 1.0, size: 1.0, sx: 0.0, sz: 0.0, ..*s };
        let mut best: Option<(f32, &Place, [f32; 2], [f32; 16], f32)> = None;
        for q in list.iter().filter(|q| !q.table) {
            let Some(p) = there(q) else { continue };
            let (dx, dz) = (x - p.at[0], z - p.at[2]);
            let (sn, c) = p.turn.sin_cos();
            let (lx, lz) = (c * dx - sn * dz, sn * dx + c * dz);
            let high = q.top * p.scale[1] + p.at[1];
            if lx.abs() > q.half[0] || lz.abs() > q.half[1] + 0.12 || best.as_ref().is_some_and(|b| b.4 >= high) {
                continue;
            }
            let lx = if q.half[0] < ONE { 0.0 } else { lx };
            best = Some((lx, q, [lx, q.hip], piece_at(&still, p, q.piece), high));
        }
        let (_, q, at, m, high) = best?;
        let on = |m: &[f32; 16], x: f32, z: f32| [m[12] + m[0] * x + m[8] * z, m[14] + m[2] * x + m[10] * z];
        let [px, pz] = on(&m, at[0], at[1]);
        // the way its front (-z) looks
        let (fx, fz) = (-m[8], -m[10]);
        let l = fx.hypot(fz).max(1e-6);
        let (fx, fz) = (fx / l, fz / l);
        // the table: the nearest edge straight ahead
        let mut edge = (FAR, 0.0f32);
        for t in list.iter().filter(|t| t.table) {
            let Some(p) = there(t) else { continue };
            let m = piece_at(&still, p, t.piece);
            let (dx, dz) = (px - m[12], pz - m[14]);
            // (in the table's frame: its axes are the matrix's columns)
            let own = |x: f32, z: f32| [m[0] * x + m[2] * z, m[8] * x + m[10] * z];
            let (o, d) = (own(dx, dz), own(fx, fz));
            let (mut t0, mut t1) = (0.0f32, f32::INFINITY);
            for a in 0..2 {
                let h = t.half[a];
                if d[a].abs() < 1e-6 {
                    if o[a].abs() > h { t1 = -1.0 }
                    continue;
                }
                let (a0, a1) = ((-h - o[a]) / d[a], (h - o[a]) / d[a]);
                (t0, t1) = (t0.max(a0.min(a1)), t1.min(a0.max(a1)));
            }
            if t0 <= t1 && t0 < edge.0 {
                edge = (t0, t.top * p.scale[1] + p.at[1]);
            }
        }
        let k = s.size;
        // (the stand leans with the ground: how much higher or lower it is there)
        let rise = |x: f32, z: f32| s.sx * (s.cos * x - s.sin * z) * k + s.sz * (s.sin * x + s.cos * z) * k;
        let (up, over) = (rise(px, pz), rise(px + fx * edge.0, pz + fz * edge.0));
        Some(Seated { x: px * k, z: pz * k, faces: (-fx).atan2(-fz).to_degrees().rem_euclid(360.0), seat: [high * k + up, q.back * k, if edge.1 > 0.0 { edge.1 * k + over } else { 0.0 }, edge.0 * k] })
    }
}
