//! A train off its rails (Kobina, 29 Dec 2026: "the train should be able to get derailed"). On them it is one number along a line (accra-train drive.rs);
//! from the moment that says it is off, its two cars are two heavy bodies joined at their middle bogie, in the same Rapier world as everything else, with
//! the speed they had. What they do then is Rapier's: they plough the ballast, fold at the joint, go over or stay up, and come to rest.
//!
//! `Wreck` is what the game's worker will hold beside its vehicles. `WreckYard` is a world of its own with a piece of ground and a bed of ballast, for the
//! train's playground. Axes are three's (x east, y up, z south); a car's own: x to its nose from the joint, y up from the rails' top, z to its right.
//! Cost: two bodies, 14 colliders and a joint while it moves; nothing once it lies still (`rest`); nothing at all while no train is off.
use crate::layout::{S_NVEH, S_OX, S_OY, S_TIME, VEH_OFF, VEH_REC};
use crate::statics::Statics;
use crate::world::{groups, Phys, DT, G_ALL, G_GROUND, G_VEHICLE};
use rapier3d::parry::utils::Array2;
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

const BOGIE: f32 = 16.82; const AXLE: f32 = 1.05; const AXLE_J: f32 = 1.3; const WHEEL: f32 = 0.42;
/// steel on stones and earth, and paint on them
const DIGS: f32 = 0.24; const SLIDES: f32 = 0.36;
/// the foremost bogie ploughs, and takes the stones before it: the rest push from behind, which is what folds a train up
const PLOUGHS: f32 = 0.75;
/// what of the speed the ground takes from a car on its wheels, sideways to them it digs in (the wheels' own friction does that)
const STILL: f32 = 0.06;
/// a pull at the joint past this (N s a step, from Rapier's own impulses) tears it (mine: some 6 MN)
const TEARS: f32 = 90_000.0;

fn v(x: f32, y: f32, z: f32) -> Vector { Vector::new(x, y, z) }

/// one car: where, how hard its last step knocked it (m/s), whether it touches
#[derive(Clone, Copy, Default)]
struct Was { v: Vector, w: Vector }
pub struct Wreck { pub car: [RigidBodyHandle; 2], joint: Option<ImpulseJointHandle>, was: [Was; 2], still: f32, /** the hardest knock since it was last told (m/s) */ pub jolt: f32, pub rest: bool }
impl Wreck {
    /// `at`: the cars' places, green then red; `mass` of the whole train (kg); `vel` along x, y, z (m/s); `spin` round up (rad/s); `roll` over its side (rad/s)
    pub fn new(ph: &mut Phys, at: [Pose; 2], mass: f32, vel: Vector, spin: f32, roll: f32) -> Wreck {
        let own = groups(G_VEHICLE, G_ALL); let leads = if vel.length() < 0.5 { 2 } else { ((at[0].rotation * Vector::X).dot(vel) < 0.0) as usize };
        // (it goes over its outer wheels: its middle is lifted and thrown aside as it turns)
        let tip = at[0].rotation * v(0.0, 0.8 * roll.abs(), 1.5 * roll);
        let mut one = |k: usize| {
            let b = ph.w.insert_body(RigidBodyBuilder::dynamic().pose(at[k]).linvel(vel + tip).angvel(v(0.0, spin, 0.0) + at[k].rotation * v(if k == 0 { roll } else { -roll }, 0.0, 0.0)).angular_damping(0.05).ccd_enabled(true).can_sleep(false));
            let w = &mut ph.w; let m = mass * 0.5;
            // (its shell: straight sides, a nose that leans back)
            let mut q = vec![]; for z in [-1.0f32, 1.0] { for p in [[0.3, 0.75, 1.36], [0.3, 1.1, 1.43], [0.3, 3.5, 1.40], [0.3, 3.98, 1.0], [19.2, 0.6, 1.36], [19.2, 1.1, 1.43], [19.4, 3.5, 1.40], [19.0, 3.98, 1.0], [21.6, 0.75, 1.0], [21.7, 1.5, 1.0], [20.6, 3.3, 0.95]] { q.push(v(p[0], p[1], z * p[2])); } }
            w.insert_collider(ColliderBuilder::convex_hull(&q).unwrap().mass(m * 0.42).friction(SLIDES).restitution(0.05).collision_groups(own), Some(b));
            // (what hangs under its floor: most of its weight is low)
            w.insert_collider(ColliderBuilder::cuboid(5.0, 0.24, 1.05).translation(v(8.0, 0.75, 0.0)).mass(m * 0.30).friction(DIGS).collision_groups(own), Some(b));
            for (x, a) in [(BOGIE, AXLE), (0.0, AXLE_J)] { if x == 0.0 && k == 1 { continue; }
                for s in [-1.0, 1.0] { w.insert_collider(ColliderBuilder::cylinder(0.80, WHEEL).rotation(v(std::f32::consts::FRAC_PI_2, 0.0, 0.0)).translation(v(x + s * a, WHEEL - 0.03, 0.0)).mass(m * 0.07).friction(if leads == k && x > 0.0 { PLOUGHS } else { DIGS }).restitution(0.02).collision_groups(own), Some(b)); } }
            b
        };
        let car = [one(0), one(1)];
        // (joined over the middle bogie: they may fold there as far as the gangway lets them, and hardly twist)
        let turn = Pose::from_parts(v(0.0, 1.0, 0.0), Rotation::from_rotation_y(std::f32::consts::PI));
        let j = GenericJointBuilder::new(JointAxesMask::LIN_AXES).local_frame1(Pose::from_parts(v(0.0, 1.0, 0.0), Rotation::IDENTITY)).local_frame2(turn).contacts_enabled(false)
            .limits(JointAxis::AngX, [-0.35, 0.35]).limits(JointAxis::AngY, [-1.0, 1.0]).limits(JointAxis::AngZ, [-0.22, 0.22]).build();
        let joint = Some(ph.w.insert_impulse_joint(car[0], car[1], j));
        Wreck { car, joint, was: [Was { v: vel, w: Vector::ZERO }; 2], still: 0.0, jolt: 0.0, rest: false }
    }
    /// after the world's step: how hard it was knocked, whether it is torn in two, whether it lies still
    pub fn stepped(&mut self, ph: &mut Phys) {
        if self.rest { return; } let mut slow = true;
        for k in 0..2 {
            let Some(b) = ph.w.bodies.get(self.car[k]) else { return }; let (l, w) = (b.linvel(), b.angvel()); let was = self.was[k];
            self.jolt = self.jolt.max((l - was.v + v(0.0, 9.81 * DT, 0.0)).length() + 4.0 * (w - was.w).length()); self.was[k] = Was { v: l, w };
            slow &= l.length() < STILL && w.length() < 0.02;
        }
        if let Some(h) = self.joint { if ph.w.impulse_joints.get(h).is_some_and(|j| { let i = j.impulses; (i[0] * i[0] + i[1] * i[1] + i[2] * i[2]).sqrt() > TEARS }) { ph.w.remove_impulse_joint(h); self.joint = None; } }
        self.still = if slow { self.still + DT } else { 0.0 };
        if self.still > 1.5 { self.rest = true; for h in self.car { if let Some(b) = ph.w.bodies.get_mut(h) { b.set_linvel(Vector::ZERO, false); b.set_angvel(Vector::ZERO, false); } } }
    }
    pub fn whole(&self) -> bool { self.joint.is_some() }
    /// how fast it goes (m/s: the quicker car), how far over it lies (rad: the one further over)
    pub fn speed(&self, ph: &Phys) -> f32 { self.car.iter().filter_map(|h| ph.w.bodies.get(*h)).map(|b| b.linvel().length()).fold(0.0, f32::max) }
    pub fn over(&self, ph: &Phys) -> f32 { self.car.iter().filter_map(|h| ph.w.bodies.get(*h)).map(|b| (b.rotation() * Vector::Y).y.clamp(-1.0, 1.0).acos()).fold(0.0, f32::max) }
    pub fn remove(self, ph: &mut Phys) { for h in self.car { ph.w.remove_body(h); } }
    /// a car's place as three keeps a matrix, a step's part `past` further on
    pub fn matrix(&self, ph: &Phys, k: usize, past: f32, o: &mut [f32]) {
        let Some(b) = ph.w.bodies.get(self.car[k]) else { return }; let (t, r) = (b.translation() + if self.rest { Vector::ZERO } else { b.linvel() * past }, *b.rotation());
        for (c, a) in [Vector::X, Vector::Y, Vector::Z].into_iter().enumerate() { let q = r * a; o[4 * c..4 * c + 4].copy_from_slice(&[q.x, q.y, q.z, 0.0]); }
        o[12..16].copy_from_slice(&[t.x + ph.ox as f32, t.y, t.z - ph.oy as f32, 1.0]);
    }
}

/// how it is thrown as it comes off, by what took it off (accra-train drive.rs `off`: 1 a bend), its speed along the green car (m/s), the bend it was in
/// (1/m, plus: to its left), and a number of its own, so that the same place throws it the same way: its turn round up, and over its side
pub fn thrown_by(how: u32, v: f32, bend: f32, seed: f32) -> (f32, f32) {
    let r = |k: f32| ((seed * 12.9898 + k * 78.233).sin() * 43758.547).fract().abs(); let side = if r(1.0) < 0.5 { -1.0 } else { 1.0 }; let fast = (v.abs() / 12.0).min(1.0);
    if how == 1 { (v * bend, 1.4 * bend.signum()) } else { (v * bend + side * fast * (0.12 + 0.25 * r(2.0)), if r(3.0) < 0.5 { side } else { -side } * fast * (0.2 + 0.5 * r(4.0))) }
}
/// a car's place from three's matrix
pub fn pose(m: &[f32], ph: &Phys) -> Pose {
    let c = |k: usize| v(m[4 * k], m[4 * k + 1], m[4 * k + 2]); let r = Rotation::from_mat3(&rapier3d::glamx::Mat3::from_cols(c(0), c(1), c(2)));
    Pose::from_parts(v(m[12] - ph.ox as f32, m[13], m[14] + ph.oy as f32), r.normalize())
}

/// a world with a piece of ground and one train in it: the playground's
#[wasm_bindgen]
pub struct WreckYard { ph: Phys, w: Option<Wreck>, fixed: Vec<ColliderHandle>, left: f32, m: [f32; 32], land: (usize, f32, Vec<f32>), told: Vec<f32> }
#[wasm_bindgen]
impl WreckYard {
    #[wasm_bindgen(constructor)]
    #[allow(clippy::new_without_default)]
    pub fn new() -> WreckYard { let _ = Statics::new; WreckYard { ph: Phys::new(), w: None, fixed: vec![], left: 0.0, m: [0.0; 32], land: (0, 1.0, vec![]), told: vec![0.0; VEH_OFF + VEH_REC * 3] } }
    /// the ground: `n` x `n` heights `cell` m apart, from its north-west corner (east, north), rows southwards; and what was there before is gone
    pub fn ground(&mut self, east: f64, north: f64, n: usize, cell: f32, h: &[f32]) {
        for c in self.fixed.drain(..) { self.ph.w.remove_collider(c); }
        let w = (n - 1) as f32 * cell; self.ph.ox = east + w as f64 * 0.5; self.ph.oy = north - w as f64 * 0.5;
        let mut d = vec![0.0f32; n * n]; for i in 0..n { for j in 0..n { d[i + j * n] = h[i * n + j]; } }
        self.land = (n, cell, h.to_vec());
        let c = ColliderBuilder::heightfield_with_flags(Array2::new(n, n, d), Vector::new(w, 1.0, w), HeightFieldFlags::FIX_INTERNAL_EDGES).friction(0.7).collision_groups(groups(G_GROUND, G_ALL));
        let c = self.ph.w.insert_collider(c, None); self.fixed.push(c);
    }
    /// a bed of ballast along a line: east, north and the rails' top at each of its points; `half` its top's half width
    pub fn bed(&mut self, line: &[f64], half: f32) {
        let p: Vec<[f64; 3]> = line.chunks_exact(3).map(|q| [q[0] - self.ph.ox, q[1] - self.ph.oy, q[2]]).collect(); if p.len() < 2 { return; }
        let (mut q, mut t) = (vec![], vec![]);
        for i in 0..p.len() {
            let (a, b) = (p[i.saturating_sub(1)], p[(i + 1).min(p.len() - 1)]); let (dx, dy) = (b[0] - a[0], b[1] - a[1]); let l = dx.hypot(dy).max(1e-6); let (nx, ny) = (-dy / l, dx / l);
            for (o, h) in [(-half - 0.9, -0.66f64), (-half, -0.21), (half, -0.21), (half + 0.9, -0.66)] { q.push(v((p[i][0] + nx * o as f64) as f32, (p[i][2] + h) as f32, -(p[i][1] + ny * o as f64) as f32)); }
            if i > 0 { let (a, b) = (4 * i as u32 - 4, 4 * i as u32); for k in 0..3 { t.push([a + k, b + k, b + k + 1]); t.push([a + k, b + k + 1, a + k + 1]); } }
        }
        // (their faces up)
        for f in &mut t { let [a, b, c] = f.map(|k| q[k as usize]); if (b - a).cross(c - a).y < 0.0 { f.swap(1, 2); } }
        if let Ok(c) = ColliderBuilder::trimesh_with_flags(q, t, TriMeshFlags::FIX_INTERNAL_EDGES) { let c = self.ph.w.insert_collider(c.friction(0.85).collision_groups(groups(G_GROUND, G_ALL)), None); self.fixed.push(c); }
    }
    /// something that stands: its middle (east, north, up), its half sizes along, up and across, its turn round up (rad, counterclockwise)
    #[allow(clippy::too_many_arguments)]
    pub fn block(&mut self, east: f64, north: f64, up: f32, along: f32, high: f32, wide: f32, turn: f32) {
        let c = ColliderBuilder::cuboid(along, high, wide).translation(v((east - self.ph.ox) as f32, up, -(north - self.ph.oy) as f32)).rotation(v(0.0, turn, 0.0)).friction(0.6).collision_groups(groups(G_GROUND, G_ALL)); let c = self.ph.w.insert_collider(c, None); self.fixed.push(c);
    }
    /// the train let go of: its cars' matrices (32), its weight (kg), its speed along the green car (m/s), what took it off, the bend it was in (thrown_by)
    pub fn off(&mut self, cars: &[f32], mass: f32, speed: f32, how: u32, bend: f32, seed: f32) { let (spin, roll) = thrown_by(how, speed, bend, seed); self.start(cars, mass, cars[0] * speed, cars[1] * speed, cars[2] * speed, spin, roll); }
    /// its cars' matrices, its weight, its speed along x, y, z, its turn round up and over its side (rad/s)
    #[allow(clippy::too_many_arguments)]
    pub fn start(&mut self, cars: &[f32], mass: f32, vx: f32, vy: f32, vz: f32, spin: f32, roll: f32) {
        self.clear(); let at = [pose(&cars[..16], &self.ph), pose(&cars[16..], &self.ph)];
        self.w = Some(Wreck::new(&mut self.ph, at, mass, v(vx, vy, vz), spin, roll)); self.left = 0.0; self.read(0.0);
    }
    /// a wreck as it was saved, lying still
    pub fn lie(&mut self, cars: &[f32], mass: f32) { self.start(cars, mass, 0.0, 0.0, 0.0, 0.0, 0.0); }
    pub fn clear(&mut self) { if let Some(w) = self.w.take() { w.remove(&mut self.ph); } }
    fn read(&mut self, past: f32) { if let Some(w) = &self.w { let (a, b) = self.m.split_at_mut(16); w.matrix(&self.ph, 0, past, a); w.matrix(&self.ph, 1, past, b); } }
    pub fn step(&mut self, dt: f32) {
        let Some(w) = &mut self.w else { return }; if w.rest { return; }
        self.left = (self.left + dt).min(0.1);
        while self.left >= DT { self.left -= DT; self.ph.step(); w.stepped(&mut self.ph); }
        self.read(self.left);
    }
    pub fn cars_ptr(&self) -> *const f32 { self.m.as_ptr() }
    /// What its wheels do to the ground, as the game's tyre marks and dust take it (layout.rs: a snapshot's head and its vehicles): its bogies as three vehicles sliding on earth, a car on
    /// its side where its lower side drags, as if a vehicle stood there upright. `way`: the driving's speed (its sign); `t` s. How many numbers `drags_ptr` then holds
    pub fn drags(&mut self, t: f32, way: f32) -> usize {
        let v = self.speed(); let m = self.m; let (ox, oy) = ((m[12] / 256.0).round() * 256.0, -(m[14] / 256.0).round() * 256.0); let mut n = 0; let way = if way < 0.0 { -1.0f32 } else { 1.0 }; let slides = (0.35 + v / 14.0).min(1.0);
        if v > 0.4 { for (car, x, axle) in [(0usize, BOGIE, AXLE), (0, 0.0, AXLE_J), (1, BOGIE, AXLE)] {
            let e = &m[car * 16..car * 16 + 16]; let at = |x: f32, y: f32, z: f32| [0usize, 1, 2].map(|i| e[i] * x + e[4 + i] * y + e[8 + i] * z + e[12 + i]); let r = &mut self.told[VEH_OFF + VEH_REC * n..VEH_OFF + VEH_REC * (n + 1)]; n += 1; r.fill(0.0);
            let (p, q) = if e[5] <= 0.6 { let mut p = at(x * 0.8, 2.2, if e[9] > 0.0 { -1.35 } else { 1.35 }); p[1] = lies(&self.land, &self.ph, p[0], p[2]); let a = (-e[2]).atan2(e[0]) * 0.5; (p, [0.0, a.sin(), 0.0, a.cos()]) }
                else { let c = |k: usize| Vector::new(e[k], e[k + 1], e[k + 2]); let q = Rotation::from_mat3(&rapier3d::glamx::Mat3::from_cols(c(0), c(4), c(8))).normalize(); (at(x, 0.0, 0.0), [q.x, q.y, q.z, q.w]) };
            r[..7].copy_from_slice(&[p[0] - ox, p[1], p[2] + oy, q[0], q[1], q[2], q[3]]); r[7] = if axle > 1.2 { 1.0 } else { 0.0 }; r[16] = v * way * if car == 1 { -1.0 } else { 1.0 }; r[20] = 4.0; r[21] = 5.0; r[22] = n as f32 - 1.0;
            for w in 0..4 { r[12 + w] = 0.39; r[25 + w] = slides; } r[25 + 4] = 255.0; } }
        self.told[S_TIME] = t; self.told[S_NVEH] = n as f32; self.told[S_OX] = ox; self.told[S_OY] = oy; VEH_OFF + VEH_REC * n
    }
    pub fn drags_ptr(&self) -> *const f32 { self.told.as_ptr() }
    pub fn speed(&self) -> f32 { self.w.as_ref().map_or(0.0, |w| w.speed(&self.ph)) }
    pub fn over(&self) -> f32 { self.w.as_ref().map_or(0.0, |w| w.over(&self.ph)) }
    /// its hardest knock since this was last asked (m/s)
    pub fn jolt(&mut self) -> f32 { self.w.as_mut().map_or(0.0, |w| std::mem::take(&mut w.jolt)) }
    pub fn rest(&self) -> bool { self.w.as_ref().is_none_or(|w| w.rest) }
    pub fn whole(&self) -> bool { self.w.as_ref().is_none_or(|w| w.whole()) }
}

/// the ground as it was told, at a place in the scene
fn lies((n, cell, h): &(usize, f32, Vec<f32>), ph: &Phys, x: f32, z: f32) -> f32 { if *n < 2 { return 0.0; } let half = (*n - 1) as f64 * *cell as f64 * 0.5; let c = |v: f64| (v / *cell as f64).clamp(0.0, *n as f64 - 1.001); let (j, i) = (c(x as f64 - ph.ox + half), c(z as f64 + ph.oy + half)); let (a, b) = (j as usize, i as usize); let (s, t) = ((j - a as f64) as f32, (i - b as f64) as f32); let g = |i: usize, j: usize| h[i * n + j]; (g(b, a) * (1.0 - s) + g(b, a + 1) * s) * (1.0 - t) + (g(b + 1, a) * (1.0 - s) + g(b + 1, a + 1) * s) * t }

#[cfg(test)]
mod tests {
    use super::*;
    fn yard(slope: f32) -> WreckYard {
        let mut y = WreckYard::new(); let n = 101; let h: Vec<f32> = (0..n * n).map(|k| { let north = 200.0 - (k / n) as f32 * 4.0; 20.0 - slope * (-north).max(0.0).min(40.0) }).collect();
        y.ground(-200.0, 200.0, n, 4.0, &h); let l: Vec<f64> = (0..101).flat_map(|k| [-200.0 + 4.0 * k as f64, 0.0, 20.51]).collect(); y.bed(&l, 1.75); y
    }
    const CARS: [f32; 32] = { let mut m = [0.0; 32]; m[0] = 1.0; m[5] = 1.0; m[10] = 1.0; m[12] = -120.0; m[13] = 20.51; m[15] = 1.0; m[16] = -1.0; m[21] = 1.0; m[26] = -1.0; m[28] = -120.0; m[29] = 20.51; m[31] = 1.0; m };
    fn go(y: &mut WreckYard, s: f32) -> (f32, f32) { let mut t = 0.0; let mut j = 0.0f32; while !y.rest() && t < s { y.step(1.0 / 60.0); t += 1.0 / 60.0; j = j.max(y.jolt()); assert!(y.m.iter().all(|v| v.is_finite())); } (t, j) }
    /// let down off the rails standing still, it settles on the stones, upright, and rests
    #[test]
    fn settles() { let mut y = yard(0.0); y.start(&CARS, 95_000.0, 0.0, 0.0, 0.0, 0.0, 0.0); let (t, j) = go(&mut y, 20.0); println!("rests after {t:.1} s, knock {j:.2}, at {:.2}, over {:.3}", y.m[13], y.over()); assert!(y.rest() && y.over() < 0.05 && y.m[13] > 20.0 && y.m[13] < 20.6 && y.whole()); }
    /// at speed it ploughs on for tens of metres and stops, above the ground, in one piece or two but in one place
    #[test]
    fn ploughs() {
        for (kmh, spin, roll, slope) in [(25.0, 0.2, 0.3, 0.0), (60.0, 0.25, 0.5, 0.0), (100.0, 0.25, 0.5, 0.0), (100.0, -0.4, 0.7, 0.25), (100.0, 0.0, 1.4, 0.0), (90.0, 0.1, -1.4, 0.0), (120.0, 0.0, 0.0, 0.0)] {
            let mut y = yard(slope); let v = kmh / 3.6; y.start(&CARS, 95_000.0, v, 0.0, 0.0, spin, roll); let (t, j) = go(&mut y, 40.0); let d = y.m[12] + 120.0;
            println!("{kmh} km/h spin {spin} roll {roll} slope {slope}: {d:.0} m, {t:.1} s, knock {j:.1}, over {:.2}, aside {:.1}, fold {:.2}, whole {}", y.over(), y.m[14], (-(y.m[0] * y.m[16] + y.m[2] * y.m[18])).clamp(-1.0, 1.0).acos(), y.whole());
            if roll.abs() > 1.2 { assert!(y.over() > 1.0); }
            assert!(y.rest() && d > 0.3 * v && d < 9.0 * v); for k in [0, 16] { assert!(y.m[k + 13] > 8.0 && y.m[k + 13] < 26.0); }
            let (a, b) = (v3(&y.m[12..]), v3(&y.m[28..])); if y.whole() { assert!((a - b).length() < 1.3, "{}", (a - b).length()); }
        }
    }
    fn v3(m: &[f32]) -> Vector { v(m[0], m[1], m[2]) }
}
