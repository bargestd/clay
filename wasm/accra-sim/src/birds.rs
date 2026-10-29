//! Birds. The simulation keeps flocks, not birds: where one is, how many, what it is doing and since when. The
//! vertex shader (src/npc/birds.ts) turns that into each bird's place and wing beat from the clock, so a flock on the
//! ground pecking and hopping, one startled into the air and settling again, a string of egrets crossing the sky and
//! kites turning in a thermal all cost nothing a frame here.

use crate::graph::CELL;
use crate::util::{hash32, pack_hex, unit, NONE};
use crate::Sim;

pub const B_GROUND: u8 = 0;
pub const B_TRANSIT: u8 = 1;
pub const B_SOAR: u8 = 2;

// species (src/npc/birds.ts SPECIES): size, wing beat and markings are the shader's
pub const SP_PIGEON: u8 = 0;
pub const SP_CROW: u8 = 1;
pub const SP_EGRET: u8 = 2;
pub const SP_KITE: u8 = 3;

const MAX_FLOCK: usize = 40;

#[derive(Clone, Copy, Default)]
pub struct Flock {
    pub alive: bool,
    pub mode: u8,
    pub species: u8,
    pub n: u8,
    /// what it was made from (a bird spot, or a road section with the top bit set), so the same one is not made twice
    pub src: u32,
    pub x: f32,
    pub y: f32,
    pub z: f32,
    /// ground: when it was startled and when it comes down. Transit: when it set off. Soaring: phase
    pub t0: f32,
    pub t1: f32,
    /// ground: the patch's radius. Transit: heading. Soaring: the circle's radius
    pub a: f32,
    /// transit: speed. Soaring: turn rate
    pub b: f32,
    pub seed: u32,
}

pub struct Birds {
    pub cap: usize,
    pub flocks: [Flock; MAX_FLOCK],
}

impl Birds {
    pub fn new(cap: usize) -> Birds {
        Birds { cap, flocks: [Flock::default(); MAX_FLOCK] }
    }
    pub fn count(&self) -> usize {
        self.flocks.iter().filter(|f| f.alive).map(|f| f.n as usize).sum()
    }
    fn slot(&mut self) -> Option<usize> {
        self.flocks.iter().position(|f| !f.alive)
    }
    fn has(&self, src: u32) -> bool {
        self.flocks.iter().any(|f| f.alive && f.src == src)
    }
}

impl Sim {
    pub(crate) fn step_birds(&mut self) {
        let now = self.t;
        let cam = self.cam;
        let total = self.b.count();
        let cap = self.b.cap;
        // ---- startle the flocks on the ground: a vehicle or a person close by, or the aircraft low overhead
        if self.step_no % 4 == 0 {
            for k in 0..MAX_FLOCK {
                let f = self.b.flocks[k];
                if !f.alive || f.mode != B_GROUND {
                    continue;
                }
                if f.t0 > -1e8 {
                    if now > f.t1 + 5.0 {
                        self.b.flocks[k].t0 = -1e9; // down again
                    }
                    continue;
                }
                let mut scare = (cam.x - f.x).powi(2) + (cam.y - f.y).powi(2) + (cam.z - f.z).powi(2) < 30.0 * 30.0;
                if !scare {
                    for i in 0..self.v.hi {
                        if self.v.alive[i] && (self.v.x[i] - f.x).powi(2) + (self.v.y[i] - f.y).powi(2) < 64.0 && self.v.v[i] > 1.0 {
                            scare = true;
                            break;
                        }
                    }
                }
                if !scare {
                    for i in 0..self.p.hi {
                        if self.p.alive[i] && self.p.speed[i] > 0.0 && (self.p.x[i] - f.x).powi(2) + (self.p.y[i] - f.y).powi(2) < 5.0 {
                            scare = true;
                            break;
                        }
                    }
                }
                if scare {
                    self.b.flocks[k].t0 = now;
                    self.b.flocks[k].t1 = now + 12.0 + 12.0 * self.rng.f();
                }
            }
        }
        if self.step_no % 20 != 7 {
            return;
        }
        // ---- drop what has gone out of range
        for k in 0..MAX_FLOCK {
            let f = self.b.flocks[k];
            if !f.alive {
                continue;
            }
            let (x, y) = match f.mode {
                B_TRANSIT => (f.x + f.a.sin() * f.b * (now - f.t0), f.y + f.a.cos() * f.b * (now - f.t0)),
                _ => (f.x, f.y),
            };
            let d2 = (x - cam.x).powi(2) + (y - cam.y).powi(2);
            let far = match f.mode { B_GROUND => 330.0f32, B_TRANSIT => 1100.0, _ => 1300.0 };
            if d2 > far * far {
                self.b.flocks[k].alive = false;
            }
        }
        if total >= cap {
            return;
        }
        let low = cam.agl < 500.0;
        // ---- gatherings on open ground (the pipeline's bird spots) and at the edge of quiet streets
        if low {
            let r = 260.0f32;
            let bg = &self.g.bgrid;
            let (i0, i1, j0, j1) = (bg.col(cam.x - r), bg.col(cam.x + r), bg.row(cam.y - r), bg.row(cam.y + r));
            let _ = CELL;
            let mut made = 0;
            for j in j0..=j1 {
                for i in i0..=i1 {
                    let (c0, c1) = (self.g.bgrid.start[j * self.g.bgrid.w + i] as usize, self.g.bgrid.start[j * self.g.bgrid.w + i + 1] as usize);
                    for q in c0..c1 {
                        let s = self.g.bgrid.items[q];
                        let su = s as usize;
                        let h = hash32(s ^ 0xB12D);
                        let (x, y, z) = (self.g.bx[su], self.g.by[su], self.g.bz[su]);
                        if h % 5 > 1 || z.is_nan() || self.b.has(s) || (x - cam.x).powi(2) + (y - cam.y).powi(2) > r * r {
                            continue;
                        }
                        let Some(k) = self.b.slot() else { return };
                        let kind = self.g.bkind[su];
                        // egrets on grass, crows and pigeons at markets and yards, crows on the beach
                        let species = match (kind, (h >> 8) % 4) { (0, 0 | 1) => SP_EGRET, (2, 0 | 1) | (3, 0) => SP_PIGEON, (1, 0) => SP_EGRET, _ => SP_CROW };
                        self.b.flocks[k] = Flock { alive: true, mode: B_GROUND, species, n: 4 + ((h >> 12) % 9) as u8, src: s, x, y, z, t0: -1e9, t1: 0.0,
                            a: 1.6 + unit(h.rotate_right(3)) * 2.2, b: 0.0, seed: h };
                        made += 1;
                        if made >= 2 {
                            break;
                        }
                    }
                }
            }
            // a few pigeons or crows at the edge of a back street
            let g = &self.g.grid;
            let (ci, cj) = (g.col(cam.x + (self.rng.f() - 0.5) * 2.0 * r), g.row(cam.y + (self.rng.f() - 0.5) * 2.0 * r));
            let (c0, c1) = (g.start[cj * g.w + ci] as usize, g.start[cj * g.w + ci + 1] as usize);
            for q in c0..c1 {
                let e = self.g.grid.items[q] as usize;
                let h = hash32(e as u32 ^ 0xC0A7);
                let src = e as u32 | 0x8000_0000;
                if !(10..=12).contains(&self.g.ecls[e]) || h % 9 != 0 || self.g.elen[e] < 30.0 || self.b.has(src) {
                    continue;
                }
                let u = self.g.elen[e] * (0.3 + 0.4 * unit(h.rotate_right(5)));
                let a = self.g.at(e, u);
                let off = (self.g.ehw[e] - 0.8).max(0.5) * if h & 16 == 0 { 1.0 } else { -1.0 };
                let (x, y) = (a.x - a.ty * off, a.y + a.tx * off);
                let z = self.g.z_at(e, u, off).0;
                if z.is_nan() || (x - cam.x).powi(2) + (y - cam.y).powi(2) > r * r {
                    continue;
                }
                let Some(k) = self.b.slot() else { return };
                self.b.flocks[k] = Flock { alive: true, mode: B_GROUND, species: if h & 32 == 0 { SP_PIGEON } else { SP_CROW }, n: 3 + ((h >> 12) % 6) as u8,
                    src, x, y, z, t0: -1e9, t1: 0.0, a: 1.2 + unit(h.rotate_right(3)), b: 0.0, seed: h };
                break;
            }
        }
        // ---- birds in the air: a flock crossing, kites circling
        let (mut transit, mut soar) = (0, 0);
        for f in self.b.flocks.iter().filter(|f| f.alive) {
            if f.mode == B_TRANSIT { transit += 1 } else if f.mode == B_SOAR { soar += 1 }
        }
        let want_transit = (cap / 60).clamp(1, 4);
        let want_soar = (cap / 90).clamp(1, 3);
        let ground = cam.z - cam.agl;
        if transit < want_transit && self.rng.f() < 0.45 {
            if let Some(k) = self.b.slot() {
                let h = self.rng.next();
                // from a point on a ring round the camera, across near it; some at the aircraft's own height
                let from = self.rng.f() * core::f32::consts::TAU;
                let dist = 480.0 + 220.0 * self.rng.f();
                let (x, y) = (cam.x + cam.vx * 4.0 + from.sin() * dist, cam.y + cam.vy * 4.0 + from.cos() * dist);
                // across, passing 60 to 250 m to one side of the aircraft (a flock through the camera fills the screen)
                let miss = (60.0 + 190.0 * self.rng.f()) * if h & 8 == 0 { 1.0 } else { -1.0 };
                let heading = from + core::f32::consts::PI + (miss / dist).atan();
                let z = if h & 3 == 0 && cam.agl > 30.0 { cam.z + (self.rng.f() - 0.65) * 50.0 } else { ground + 22.0 + 80.0 * self.rng.f() };
                let species = match (h >> 4) % 6 { 0 | 1 => SP_EGRET, 2 | 3 => SP_PIGEON, _ => SP_CROW };
                let n = if species == SP_EGRET { 5 + (h >> 8) % 9 } else { 2 + (h >> 8) % 7 } as u8;
                self.b.flocks[k] = Flock { alive: true, mode: B_TRANSIT, species, n, src: NONE, x, y, z: z.max(ground + 12.0), t0: now, t1: 0.0, a: heading,
                    b: if species == SP_PIGEON { 14.0 } else { 10.5 } + 2.0 * self.rng.f(), seed: h };
            }
        }
        if soar < want_soar && self.rng.f() < 0.3 {
            if let Some(k) = self.b.slot() {
                let h = self.rng.next();
                let from = self.rng.f() * core::f32::consts::TAU;
                let dist = 150.0 + 420.0 * self.rng.f();
                self.b.flocks[k] = Flock { alive: true, mode: B_SOAR, species: SP_KITE, n: 1 + ((h >> 8) % 4) as u8, src: NONE,
                    x: cam.x + cam.vx * 6.0 + from.sin() * dist, y: cam.y + cam.vy * 6.0 + from.cos() * dist,
                    z: ground + 70.0 + 170.0 * self.rng.f(), t0: self.rng.f() * 100.0, t1: 0.0, a: 28.0 + 45.0 * self.rng.f(), b: 0.0, seed: h };
            }
        }
    }

    /// markings: the tint a flock's birds are multiplied by in the shader (species sets the pattern)
    pub(crate) fn bird_tint(species: u8, h: u32) -> f32 {
        pack_hex(match species {
            SP_PIGEON => [0x8a8e96, 0x6f737a, 0x9a8672, 0xb9b4a8][(h % 4) as usize],
            SP_CROW => 0x18191c,
            SP_EGRET => 0xf2f0ea,
            _ => [0x4a3626, 0x3a2c22, 0x5a4634][(h % 3) as usize],
        })
    }
}
