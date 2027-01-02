//! Parked cars: the pipeline's verge spots (clear of buildings, walls and other roads), some of them taken, the same
//! ones each time a street comes back into range. They are places and colours, not road users: nothing steps them,
//! and they are drawn through the vehicles' own groups.

use crate::util::{hash32, pack_hex, unit};
use crate::veh::{PAINT, VF_TAXI};
use crate::{Sim, M_HATCH, M_PICKUP, M_SEDAN, M_SUV, M_TROTRO};

pub struct Parked {
    pub cap: usize,
    pub n: usize,
    pub x: Vec<f32>,
    pub y: Vec<f32>,
    pub z: Vec<f32>,
    pub h: Vec<f32>,
    pub kind: Vec<u8>,
    /// the model drawn (its kind is its role)
    pub model: Vec<u8>,
    pub flags: Vec<u8>,
    pub col: Vec<f32>,
    pub spot: Vec<u32>,
    pub born: Vec<f32>,
    /// spots in use
    pub live: Vec<u32>,
    /// anti-theft alarms that go (Kobina, 1 Jan 2027: "explosions should be able to set off some anti theft alarms"): east, north, until when (0: none), and whether that car's lamps
    /// were lit before (0, 4; 9: not seen yet). Set by game.rs alarm, from the physics
    pub rings: [[f32; 3]; RINGS],
    lit: [u8; RINGS],
}
const RINGS: usize = 6;

impl Parked {
    pub fn new(cap: usize, spots: usize) -> Parked {
        let f = || vec![0.0f32; cap];
        Parked { cap, n: 0, x: f(), y: f(), z: f(), h: f(), kind: vec![0; cap], model: vec![0; cap], flags: vec![0; cap], col: f(), spot: vec![0; cap], born: f(),
            live: vec![0; spots / 32 + 1], rings: [[0.0; 3]; RINGS], lit: [9; RINGS] }
    }
    /// The lamps of the cars whose alarm goes, on and off some twice a second (their flags' lit bit: out.rs); as they were once it stops. Nothing where none goes
    pub(crate) fn flash(&mut self, t: f32) {
        for r in 0..RINGS {
            let [x, y, until] = self.rings[r];
            if until <= 0.0 {
                continue;
            }
            let over = t >= until;
            let near = (0..self.n).map(|k| (k, (self.x[k] - x).powi(2) + (self.y[k] - y).powi(2))).filter(|k| k.1 < 2.25).min_by(|a, b| a.1.total_cmp(&b.1));
            if let Some((k, _)) = near {
                if self.lit[r] == 9 {
                    self.lit[r] = self.flags[k] & 4;
                }
                let on = if over { self.lit[r] } else if (t * 2.2).fract() < 0.5 { 4 } else { 0 };
                self.flags[k] = self.flags[k] & !4 | on;
            }
            if over {
                (self.rings[r], self.lit[r]) = ([0.0; 3], 9);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// the lamps of the one that rings go on and off, those of the one beside it do not, and it is as it was after
    #[test]
    fn a_ringing_car_flashes() {
        let mut p = Parked::new(4, 32);
        p.n = 2;
        (p.x[1], p.flags[0]) = (3.0, VF_TAXI);
        p.rings[0] = [0.2, 0.1, 5.0];
        let seen: Vec<u8> = (0..100).map(|k| { p.flash(k as f32 * 0.04); assert_eq!(p.flags[1], 0); p.flags[0] }).collect();
        assert!(seen.contains(&(VF_TAXI | 4)) && seen.contains(&VF_TAXI));
        p.flash(5.1);
        assert_eq!((p.flags[0], p.rings[0][2]), (VF_TAXI, 0.0));
    }
}

impl Sim {
    /// every second: let go of the ones out of range, take up the spots that have come into it
    pub(crate) fn step_parked(&mut self) {
        let r = self.cfg.veh_radius.min(420.0);
        let (cx, cy) = (self.cam.x + self.cam.vx, self.cam.y + self.cam.vy);
        let far2 = (r * 1.2).powi(2);
        let mut k = 0;
        while k < self.k.n {
            if (self.k.x[k] - cx).powi(2) + (self.k.y[k] - cy).powi(2) > far2 {
                let s = self.k.spot[k] as usize;
                self.k.live[s >> 5] &= !(1 << (s & 31));
                let last = self.k.n - 1;
                let p = &mut self.k;
                p.x[k] = p.x[last];
                p.y[k] = p.y[last];
                p.z[k] = p.z[last];
                p.h[k] = p.h[last];
                p.kind[k] = p.kind[last];
                p.model[k] = p.model[last];
                p.flags[k] = p.flags[last];
                p.col[k] = p.col[last];
                p.spot[k] = p.spot[last];
                p.born[k] = p.born[last];
                p.n = last;
            } else {
                k += 1;
            }
        }
        let warm = self.warm > 0.0;
        let taken = if self.cam.night > 0.5 { 62 } else { 48 };
        let g = &self.g.kgrid;
        let (i0, i1, j0, j1) = (g.col(cx - r), g.col(cx + r), g.row(cy - r), g.row(cy + r));
        // a car park's own cars have what the streets round it leave of the cap, and never less than half of it; where that
        // is too few for them all, the same share of every row stays empty
        let (mut near, mut lots) = (0.0f32, 0u32);
        for &s in &self.g.klots {
            let s = s as usize;
            if (self.g.kx[s] - cx).powi(2) + (self.g.ky[s] - cy).powi(2) < r * r {
                near += self.g.kown[s] as f32 / 255.0;
                lots += 1;
            }
        }
        let mut share = 1.0f32;
        if lots > 0 {
            let all: u32 = (j0..=j1).map(|j| g.start[j * g.w + i1 + 1] - g.start[j * g.w + i0]).sum();
            let cap = self.k.cap as f32;
            share = ((cap * 0.97 - (all.saturating_sub(lots) as f32 * taken as f32 * 0.01).min(cap * 0.5)) / near.max(1.0)).min(1.0);
        }
        for j in j0..=j1 {
            for i in i0..=i1 {
                let (c0, c1) = (self.g.kgrid.start[j * self.g.kgrid.w + i] as usize, self.g.kgrid.start[j * self.g.kgrid.w + i + 1] as usize);
                for q in c0..c1 {
                    let s = self.g.kgrid.items[q] as usize;
                    let hs = hash32(s as u32 ^ 0x9A2C_11D5);
                    if self.k.live[s >> 5] & (1 << (s & 31)) != 0 {
                        continue;
                    }
                    let (x, y, z) = (self.g.kx[s], self.g.ky[s], self.g.kz[s]);
                    // fuller where the roads are busy, emptier in quiet streets; a car park as full as it is laid to be
                    let own = self.g.kown[s] as u32;
                    let full = if own > 0 { (own as f32 * share * (100.0 / 255.0)) as u32 } else { ((taken as f32 * (0.5 + 0.5 * self.g.activity(x, y).1.min(1.8))) as u32).min(92) };
                    if hs % 100 >= full {
                        continue;
                    }
                    let d2 = (x - cx).powi(2) + (y - cy).powi(2);
                    // (never taken up in plain view: a car that was not there a moment ago is seen to appear. In view
                    // only at the edge of the range, where a car is a few pixels and the far traffic's dots end)
                    if d2 > r * r || z.is_nan() || (!warm && d2 < (r * 0.86).powi(2) && self.cam.sees(x, y, z + 1.0, 4.0)) {
                        continue;
                    }
                    if self.k.n >= self.k.cap {
                        return;
                    }
                    let k = self.k.n;
                    self.k.n += 1;
                    self.k.live[s >> 5] |= 1 << (s & 31);
                    let pick = (hs >> 8) % 100;
                    let taxi_m = if (84..95).contains(&pick) { self.pick_taxi(hash32(hs ^ 0x7A11_C0DE)) } else { None };
                    let (kind, taxi) = if let Some(m) = taxi_m { (self.model_role[m as usize], true) }
                        else if pick < 30 { (M_SEDAN, false) } else if pick < 54 { (M_HATCH, false) } else if pick < 74 { (M_SUV, false) }
                        else if pick < 84 { (M_PICKUP, false) } else if pick < 95 { (if hs & 1 == 0 { M_SEDAN } else { M_HATCH }, true) } else { (M_TROTRO, false) };
                    // the way it faces (clockwise from north), as the yaw the shaders turn models by
                    let hd = self.g.khd[s] + (unit(hs.rotate_right(3)) - 0.5) * 0.08;
                    // (a taxi where no model has a taxi's weight: the built saloon or hatchback, as in veh.rs spawn_at)
                    let model = taxi_m.unwrap_or_else(|| if taxi { kind } else { self.pick_model(kind, hash32(hs ^ 0x6D0D_E1A5)) });
                    let p = &mut self.k;
                    p.x[k] = x;
                    p.y[k] = y;
                    p.z[k] = z;
                    p.h[k] = hd.sin().atan2(-hd.cos());
                    p.kind[k] = kind;
                    p.model[k] = model;
                    p.flags[k] = if taxi { VF_TAXI } else { 0 };
                    p.col[k] = pack_hex(PAINT[(hs >> 16) as usize % PAINT.len()]);
                    p.spot[k] = s as u32;
                    p.born[k] = self.t;
                }
            }
        }
    }
}
