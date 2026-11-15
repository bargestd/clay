// The wasm API (wasm-bindgen) for a worker: a handful of calls a tick, never one per body. Bulk data crosses through
// buffers the page views in wasm memory: `params` (the page writes a spawn's description there before calling spawn),
// `out` (descriptions, picks, read-outs), the snapshot and the events. Layouts: engine/physics/src/protocol.ts mirrors
// every offset here.
use crate::body::{self, BodyDesc};
use crate::sim::Sim;
use crate::world::*;
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

const PARAMS: usize = 4096;
const OUT: usize = 8192;
/// floats a spawn's head takes in `params`, then PRIM_REC a primitive
pub const SPAWN_HEAD: usize = 21;
pub const PRIM_REC: usize = 13;

#[wasm_bindgen]
pub struct Physics {
    sim: Sim,
    params: Vec<f32>,
    out: Vec<f32>,
}

fn read_prim(p: &[f32]) -> Prim {
    Prim {
        shape: p[0] as u8,
        dims: [p[1], p[2], p[3], p[4]],
        local: Pose::from_parts(Vector::new(p[5], p[6], p[7]), Rotation::from_xyzw(p[8], p[9], p[10], p[11]).normalize()),
        tint: p[12] as u8,
    }
}

#[wasm_bindgen]
impl Physics {
    #[wasm_bindgen(constructor)]
    pub fn new(max_items: u32) -> Physics {
        Physics { sim: Sim::new(max_items.clamp(16, 65536) as usize), params: vec![0.0; PARAMS], out: vec![0.0; OUT] }
    }

    pub fn params_ptr(&self) -> *const f32 {
        self.params.as_ptr()
    }
    pub fn out_ptr(&self) -> *const f32 {
        self.out.as_ptr()
    }
    pub fn snap_ptr(&self) -> *const f32 {
        self.sim.world.snap.as_ptr()
    }
    /// floats of the snapshot in use (the header and every slot up to the last used)
    pub fn snap_len(&self) -> u32 {
        (SNAP_HEAD + self.sim.world.items.len() * ITEM_REC) as u32
    }
    pub fn snap_cap(&self) -> u32 {
        self.sim.world.snap.len() as u32
    }
    pub fn events_ptr(&self) -> *const f32 {
        self.sim.world.out.as_ptr()
    }
    pub fn events_len(&self) -> u32 {
        self.sim.world.out.len() as u32
    }
    pub fn clear_events(&mut self) {
        self.sim.world.out.clear();
        self.sim.world.dropped = 0;
    }

    pub fn step(&mut self, n: u32) {
        self.sim.step(n);
    }
    pub fn time(&self) -> f64 {
        self.sim.world.time
    }

    pub fn set_gravity(&mut self, g: f32) {
        self.sim.world.gravity = g;
        self.sim.world.w.wake_up_all(true);
    }
    /// solver substeps a step (Rapier's num_solver_iterations)
    pub fn set_solver(&mut self, iterations: u32) {
        self.sim.world.w.integration_parameters.num_solver_iterations = (iterations as usize).clamp(1, 16);
    }

    pub fn ground(&mut self, half: f32, material: u32) -> i32 {
        body::ground(&mut self.sim.world, half, material as u8).map_or(-1, |i| i as i32)
    }

    /// A body from `params`: nprims, material, fixed, ccd, kind, mass, position, rotation (x y z w), velocity, angular
    /// velocity, linear and angular damping; then each primitive: shape, four dims, local position, local rotation, tint.
    pub fn spawn(&mut self) -> i32 {
        let p = &self.params;
        let n = (p[0] as usize).min((PARAMS - SPAWN_HEAD) / PRIM_REC);
        let prims = (0..n).map(|k| read_prim(&p[SPAWN_HEAD + k * PRIM_REC..SPAWN_HEAD + (k + 1) * PRIM_REC])).collect();
        let d = BodyDesc {
            prims,
            material: p[1] as u8,
            fixed: p[2] != 0.0,
            ccd: p[3] != 0.0,
            kind: if p[4] > 0.0 { p[4] as u8 } else { K_PROP },
            mass: p[5],
            pos: Vector::new(p[6], p[7], p[8]),
            rot: Rotation::from_xyzw(p[9], p[10], p[11], p[12]).normalize(),
            linvel: Vector::new(p[13], p[14], p[15]),
            angvel: Vector::new(p[16], p[17], p[18]),
            linear_damping: p[19],
            angular_damping: p[20],
        };
        body::spawn(&mut self.sim.world, d).map_or(-1, |i| i as i32)
    }

    pub fn remove(&mut self, item: u32) {
        self.sim.world.remove_item(item);
    }

    /// Everything taken away (items, joints); the page adds its ground again.
    pub fn clear(&mut self) {
        self.sim.clear();
    }

    /// What an item is and how to draw it, into `out`: kind, material, owner's kind, owner, part, generation, the number
    /// of primitives, then PRIM_REC floats each. Returns the floats written (0: no such item).
    pub fn describe(&mut self, item: u32) -> u32 {
        let Some(it) = self.sim.world.items.get(item as usize) else { return 0 };
        if !it.alive {
            return 0;
        }
        let o = &mut self.out;
        o[..7].copy_from_slice(&[it.kind as f32, it.material as f32, it.okind as f32, if it.owner == NONE { -1.0 } else { it.owner as f32 }, it.part as f32, it.gen as f32, it.prims.len() as f32]);
        let mut k = 7;
        for p in &it.prims {
            if k + PRIM_REC > OUT {
                break;
            }
            let (t, q) = (p.local.translation, p.local.rotation);
            o[k..k + PRIM_REC].copy_from_slice(&[p.shape as f32, p.dims[0], p.dims[1], p.dims[2], p.dims[3], t.x, t.y, t.z, q.x, q.y, q.z, q.w, p.tint as f32]);
            k += PRIM_REC;
        }
        k as u32
    }

    pub fn impulse(&mut self, item: u32, jx: f32, jy: f32, jz: f32, px: f32, py: f32, pz: f32) {
        self.sim.wake_item(item);
        body::impulse(&mut self.sim.world, item, Vector::new(jx, jy, jz), Vector::new(px, py, pz));
    }
    pub fn kick(&mut self, item: u32, vx: f32, vy: f32, vz: f32) {
        self.sim.wake_item(item);
        body::kick(&mut self.sim.world, item, Vector::new(vx, vy, vz));
    }
    pub fn explode(&mut self, x: f32, y: f32, z: f32, radius: f32, power: f32) -> u32 {
        self.sim.wake_near(Vector::new(x, y, z), radius);
        body::explode(&mut self.sim.world, Vector::new(x, y, z), radius, power)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn joint(&mut self, kind: u32, a: u32, b: u32, x: f32, y: f32, z: f32, ax: f32, ay: f32, az: f32, lo: f32, hi: f32, break_force: f32, break_torque: f32) -> i32 {
        let bf = if break_force <= 0.0 { f32::INFINITY } else { break_force };
        let bt = if break_torque <= 0.0 { f32::INFINITY } else { break_torque };
        body::joint(&mut self.sim.world, kind as u8, a, b, Vector::new(x, y, z), Vector::new(ax, ay, az), [lo, hi], bf, bt).map_or(-1, |j| j as i32)
    }
    pub fn remove_joint(&mut self, j: u32) {
        self.sim.world.remove_joint(j);
    }

    /// The first item along a ray; `out` gets the point and the normal. -1: nothing.
    #[allow(clippy::too_many_arguments)]
    pub fn pick(&mut self, ox: f32, oy: f32, oz: f32, dx: f32, dy: f32, dz: f32, max: f32) -> i32 {
        match self.sim.world.pick(Vector::new(ox, oy, oz), Vector::new(dx, dy, dz), max) {
            Some((item, p, n)) => {
                self.out[..6].copy_from_slice(&[p.x, p.y, p.z, n.x, n.y, n.z]);
                if item == NONE { -1 } else { item as i32 }
            }
            None => -1,
        }
    }

    pub fn grab(&mut self, item: u32, x: f32, y: f32, z: f32, strength: f32) -> bool {
        self.sim.wake_item(item);
        self.sim.world.grab(item, Vector::new(x, y, z), strength)
    }
    pub fn grab_move(&mut self, x: f32, y: f32, z: f32) {
        self.sim.world.grab_move(Vector::new(x, y, z));
    }
    pub fn release(&mut self) {
        self.sim.world.release();
    }

    /// An item's material, live: friction, bounce and (keeping its shape) density.
    pub fn set_material(&mut self, item: u32, material: u32) {
        let w = &mut self.sim.world;
        let Some(bh) = w.item_body(item) else { return };
        let m = crate::material::get(material as u8);
        let cs: Vec<ColliderHandle> = w.w.bodies[bh].colliders().to_vec();
        for c in cs {
            let col = &mut w.w.colliders[c];
            col.set_friction(m.friction);
            col.set_restitution(m.restitution);
            col.set_density(m.density);
        }
        w.w.bodies[bh].recompute_mass_properties_from_colliders(&w.w.colliders);
        w.items[item as usize].material = material as u8;
    }

    #[allow(clippy::too_many_arguments)]
    pub fn set_velocity(&mut self, item: u32, vx: f32, vy: f32, vz: f32, wx: f32, wy: f32, wz: f32) {
        let w = &mut self.sim.world;
        if let Some(bh) = w.item_body(item) {
            let b = &mut w.w.bodies[bh];
            b.set_linvel(Vector::new(vx, vy, vz), true);
            b.set_angvel(Vector::new(wx, wy, wz), true);
        }
    }

    /// An item's mass, velocity, angular velocity and kinetic energy into `out`; false when it has no body.
    pub fn item_info(&mut self, item: u32) -> bool {
        let w = &self.sim.world;
        let Some(bh) = w.item_body(item) else { return false };
        let b = &w.w.bodies[bh];
        let (v, av) = (b.linvel(), b.angvel());
        let ke = 0.5 * b.mass() * v.length_squared();
        self.out[..8].copy_from_slice(&[b.mass(), v.x, v.y, v.z, av.x, av.y, av.z, ke]);
        true
    }

    /// The kinetic energy of everything that moves (J), and its momentum into `out` (N s).
    pub fn energy(&mut self) -> f32 {
        let (mut e, mut p) = (0.0f32, Vector::ZERO);
        for (_, b) in self.sim.world.w.bodies.iter() {
            if b.is_dynamic() {
                let v = b.linvel();
                e += 0.5 * b.mass() * v.length_squared();
                p += v * b.mass();
            }
        }
        self.out[..3].copy_from_slice(&[p.x, p.y, p.z]);
        e
    }
}

// ---- creatures (engine/physics/playground/ragdoll.html): made, read and tuned by number, a call each, never one per
// part. A creature's id is its slot in the simulation; its parts are ordinary items (drawn and picked like any other).

/// floats `creature_report` writes: the nervous system's report (REPORT), then the whole body's lean, the ground's
/// height, the swinging foot's target (x y z), the support polygon's corner count and centre (x z), the centre of
/// mass's velocity (x y z), the balance's hip shift (x z), the polygon's corners (x z, 16 of them); then the helper's or
/// the pins' force (share of the weight), how far the pelvis is off its moving path (m), how far up to speed,
/// whether it is asked to move, and whether it is kinematic
pub const CREATURE_REPORT: usize = crate::creature::nerves::REPORT + 13 + 32 + 6;
/// floats a joint in `creature_joints`: its turn now and its target (x y z, rad), how hard it worked (share of its
/// strength) and the load it held up (N m)
pub const JOINT_REC: usize = 8;

#[wasm_bindgen]
impl Physics {
    /// A human standing on the ground at (x, z), facing `heading` (rad about y; 0 faces +z): its height (m), mass (kg),
    /// build (0 male .. 1 female) and strength (1 an average adult's). Its id, or -1.
    #[allow(clippy::too_many_arguments)]
    pub fn creature_human(&mut self, x: f32, z: f32, heading: f32, height: f32, mass: f32, female: f32, strength: f32) -> i32 {
        use crate::creature::human::{human, HumanSpec};
        let spec = HumanSpec { height: height.clamp(0.5, 2.5), mass: mass.clamp(10.0, 250.0), female: female.clamp(0.0, 1.0), strength: strength.clamp(0.1, 3.0) };
        let at = Vector::new(x, self.stand_on(x, z, heading, 0.09 * spec.height / 1.75), z);
        self.sim.add_creature(|w, id| crate::creature::Creature::spawn(w, id, human(spec), at, heading, Vector::ZERO)).map_or(-1, |i| i as i32)
    }

    /// An animal (0 dog, 1 goat, 2 cow) of `mass` kg standing at (x, z) facing `heading`. Its id, or -1.
    pub fn creature_animal(&mut self, kind: u32, x: f32, z: f32, heading: f32, mass: f32) -> i32 {
        use crate::creature::animal::{quadruped, Animal};
        let a = match kind { 1 => Animal::Goat, 2 => Animal::Cow, _ => Animal::Dog };
        let at = Vector::new(x, self.stand_on(x, z, heading, 0.1), z);
        self.sim.add_creature(|w, id| crate::creature::Creature::spawn(w, id, quadruped(a, mass.max(1.0)), at, heading, Vector::ZERO)).map_or(-1, |i| i as i32)
    }

    /// The height a body set down at (x, z) facing `heading` stands at: the higher of the ground under its two sides,
    /// `half` m either side (0: the floor, where nothing is under it). (The world's queries are brought up to date
    /// first: scenery made since its last step was not in them, and a person set down on stairs made just before stood
    /// inside the landing.)
    fn stand_on(&mut self, x: f32, z: f32, heading: f32, half: f32) -> f32 {
        self.sim.world.w.detect_collisions(&(), &());
        let (s, c) = heading.sin_cos();
        let (lx, lz) = (c * half, -s * half);
        let w = &self.sim.world;
        let g = [w.ground_at(x + lx, z + lz), w.ground_at(x - lx, z - lz)].into_iter().flatten().fold(f32::NEG_INFINITY, f32::max);
        if g.is_finite() { g } else { 0.0 }
    }

    pub fn creature_remove(&mut self, id: u32) {
        self.sim.remove_creature(id);
    }

    /// The nervous system's numbers as JSON, in their order (an index is a number's key for `creature_set`):
    /// [{key, group, label, unit, def, min, max, doc}]
    pub fn creature_params(&self) -> String {
        crate::creature::nerves::params::json()
    }

    /// creature `id`'s number `k` set to `v` (clamped to its range); false when there is no such creature or number
    pub fn creature_set(&mut self, id: u32, k: u32, v: f32) -> bool {
        use crate::creature::nerves::params::DEFS;
        let Some(c) = self.sim.creature(id) else { return false };
        let Some(d) = DEFS.get(k as usize) else { return false };
        c.nerves.params.v[k as usize] = if v.is_finite() { v.clamp(d.min, d.max) } else { d.def };
        true
    }

    /// creature `id`'s number `k` (NaN: none)
    pub fn creature_get(&mut self, id: u32, k: u32) -> f32 {
        self.sim.creature(id).and_then(|c| c.nerves.params.v.get(k as usize).copied()).unwrap_or(f32::NAN)
    }

    /// The names of creature `id`'s parts as JSON, in their order (a part's index is its number in the item
    /// descriptions and in `creature_joints`)
    pub fn creature_parts(&mut self, id: u32) -> String {
        let Some(c) = self.sim.creature(id) else { return String::from("[]") };
        let mut s = String::from("[");
        for (i, p) in c.plan.parts.iter().enumerate() {
            if i > 0 {
                s.push(',');
            }
            s.push('"');
            s.push_str(p.name);
            s.push('"');
        }
        s.push(']');
        s
    }

    /// What creature `id` senses and does now, into `out` (CREATURE_REPORT floats); 0 when there is no such creature
    pub fn creature_report(&mut self, id: u32) -> u32 {
        let Some(c) = self.sim.creature(id) else { return 0 };
        let s = &c.senses;
        let r = c.nerves.report(s);
        let o = &mut self.out;
        let n = r.len();
        o[..n].copy_from_slice(&r);
        let b = &c.nerves.balance;
        let to = if b.swing >= 0 { b.to } else { Vector::splat(f32::NAN) };
        o[n..n + 13].copy_from_slice(&[s.lean, s.ground_y, to.x, to.y, to.z, s.poly_n as f32, s.poly_center.x, s.poly_center.y, s.vel.x, s.vel.y, s.vel.z, b.shift.x, b.shift.y]);
        for k in 0..16 {
            let p = s.poly[k];
            o[n + 13 + k * 2] = p.x;
            o[n + 14 + k * 2] = p.y;
        }
        let mv = &c.nerves.mover;
        o[n + 45] = if c.nerves.mode == crate::creature::nerves::Mode::Move { mv.help } else { c.nerves.getup.help };
        o[n + 46] = mv.off;
        o[n + 47] = mv.go;
        o[n + 48] = if c.nerves.want.is_some() { 1.0 } else { 0.0 };
        o[n + 49] = if c.kinematic { 1.0 } else { 0.0 };
        o[n + 50] = if c.nerves.mode == crate::creature::nerves::Mode::Move { mv.stumble } else { 0.0 };
        CREATURE_REPORT as u32
    }

    /// Creature `id`'s joints into `out` (JOINT_REC floats each, its parts but the root, in order); the floats written
    pub fn creature_joints(&mut self, id: u32) -> u32 {
        use crate::creature::pose::{local, motor_angles};
        let Some(c) = self.sim.creature(id) else { return 0 };
        let n = c.senses.n.min(c.plan.parts.len());
        let mut k = 0;
        for i in 1..n {
            if k + JOINT_REC > OUT {
                break;
            }
            let p = c.plan.parts[i].parent as usize;
            let now = motor_angles(local(c.senses.parts[p].rot, c.senses.parts[i].rot));
            let tg = motor_angles(c.motor.target[i]);
            self.out[k..k + JOINT_REC].copy_from_slice(&[now[0], now[1], now[2], tg[0], tg[1], tg[2], c.muscles.load[i], c.muscles.held[i]]);
            k += JOINT_REC;
        }
        k as u32
    }

    /// An impulse (N s) on part `part` of creature `id`, at a world point (a shove, a blow)
    #[allow(clippy::too_many_arguments)]
    pub fn creature_push(&mut self, id: u32, part: u32, jx: f32, jy: f32, jz: f32, px: f32, py: f32, pz: f32) {
        let w = &mut self.sim.world;
        if let Some(Some(c)) = self.sim.creatures.get_mut(id as usize) {
            c.push(w, part as usize, Vector::new(jx, jy, jz), Vector::new(px, py, pz));
        }
    }

    /// Creature `id`'s parts set going at a velocity (m/s), all together: thrown, or dropped moving
    pub fn creature_velocity(&mut self, id: u32, vx: f32, vy: f32, vz: f32) {
        if let Some(c) = self.sim.creatures.get_mut(id as usize).and_then(|c| c.as_mut()) {
            c.wake(&mut self.sim.world);
        }
        let w = &mut self.sim.world;
        if let Some(Some(c)) = self.sim.creatures.get(id as usize) {
            for &b in &c.bodies {
                if let Some(rb) = w.w.bodies.get_mut(b) {
                    rb.set_linvel(Vector::new(vx, vy, vz), true);
                }
            }
        }
    }

    /// Creature `id` lifted `h` metres, as it stands, its parts still (to be dropped)
    pub fn creature_lift(&mut self, id: u32, h: f32) {
        if let Some(c) = self.sim.creatures.get_mut(id as usize).and_then(|c| c.as_mut()) {
            c.wake(&mut self.sim.world);
        }
        let w = &mut self.sim.world;
        if let Some(Some(c)) = self.sim.creatures.get(id as usize) {
            for &b in &c.bodies {
                if let Some(rb) = w.w.bodies.get_mut(b) {
                    let t = rb.translation() + Vector::new(0.0, h, 0.0);
                    rb.set_translation(t, true);
                    rb.set_linvel(Vector::ZERO, true);
                    rb.set_angvel(Vector::ZERO, true);
                }
            }
        }
    }

    /// Creature `id` laid on the ground where it is, still: `how` 0 on its back, 1 on its front, 2 on its side (turned
    /// about its own axes, so whichever way it faced), as if it had fallen and lain a moment
    pub fn creature_lay(&mut self, id: u32, how: u32) {
        let w = &mut self.sim.world;
        if let Some(Some(c)) = self.sim.creatures.get_mut(id as usize) {
            c.lay(w, how);
        }
    }

    /// The least extra inner solver passes creature `id`'s island has (it adds its own while it reacts:
    /// body.react_passes), for tuning
    pub fn creature_solver(&mut self, id: u32, extra: u32) {
        if let Some(c) = self.sim.creature(id) {
            c.passes_floor = extra.min(15);
        }
    }

    /// A motion clip for every creature of its body plan to play (clip.rs): what it is for (0 getting up from the back,
    /// 1 from the front, 2 from lying prone), the parts it was made for, frames a second and frames. Its index; its
    /// frames follow through `clip_frames`.
    pub fn clip_add(&mut self, using: u32, parts: u32, fps: f32, len: u32) -> i32 {
        use crate::creature::clip::{Clip, ClipUse};
        let using = ClipUse::from_u32(using);
        // (one of each: a clip for the same use and body replaces the old)
        let c = Clip::new(using, parts as usize, fps, (len as usize).clamp(2, 100_000));
        let at = self.sim.clips.iter().position(|o| o.using == using && o.parts == c.parts);
        match at {
            Some(i) => {
                self.sim.clips[i] = c;
                i as i32
            }
            None => {
                self.sim.clips.push(c);
                self.sim.clips.len() as i32 - 1
            }
        }
    }

    /// `count` frames of clip `clip` from frame `first`, from `params` (the clip's record a frame); false when they do
    /// not fit
    pub fn clip_frames(&mut self, clip: u32, first: u32, count: u32) -> bool {
        let Some(c) = self.sim.clips.get_mut(clip as usize) else { return false };
        let r = c.rec();
        let (a, n) = (first as usize * r, count as usize * r);
        if n > PARAMS || a + n > c.frames.len() {
            return false;
        }
        c.frames[a..a + n].copy_from_slice(&self.params[..n]);
        true
    }

    /// Creature `id` moves by motion capture (nerves/moving.rs) on the clip made for `using` (3 walk, 4 run) the way
    /// `heading` (rad about y; 0 faces +z): it sets off once it stands steady, turns towards `heading` as it goes, and
    /// walks on after anything that knocks it. False when there is no such clip for its body plan.
    pub fn creature_move(&mut self, id: u32, using: u32, heading: f32) -> bool {
        use crate::creature::clip::ClipUse;
        let using = ClipUse::from_u32(using);
        let Some(c) = self.sim.creatures.get_mut(id as usize).and_then(|c| c.as_mut()) else { return false };
        let n = c.plan.parts.len();
        let Some(clip) = self.sim.clips.iter().position(|k| k.using == using && k.looped && k.parts == n) else { return false };
        c.nerves.want = Some(crate::creature::nerves::Want::new(clip, heading));
        true
    }

    /// Creature `id` walks back and forth between (x0, z0) and (x1, z1) on the clip made for `using` (3 walk, 4 run),
    /// making for the first point first. False when there is no such clip for its body plan.
    pub fn creature_route(&mut self, id: u32, using: u32, x0: f32, z0: f32, x1: f32, z1: f32) -> bool {
        if !self.creature_move(id, using, 0.0) {
            return false;
        }
        let Some(c) = self.sim.creature(id) else { return false };
        if let Some(w) = c.nerves.want.as_mut() {
            w.route = Some([Vec2::new(x0, z0), Vec2::new(x1, z1)]);
            w.steer(crate::creature::pose::xz(c.senses.com), 0.0);
        }
        true
    }

    /// Whether creature `id` may go kinematic (its cheapest tier: its parts follow its clip exactly) while it walks
    /// calmly on a clip; anything dynamic coming near wakes it.
    pub fn creature_tier(&mut self, id: u32, kinematic: bool) {
        if let Some(c) = self.sim.creature(id) {
            c.tier_kinematic = kinematic;
        }
    }

    /// How the creatures are into `out`: how many, how many kinematic, then how many in each mode (stand, fall, air,
    /// ground, limp, get up, move); the floats written.
    pub fn creatures_summary(&mut self) -> u32 {
        let mut o = [0.0f32; 9];
        for c in self.sim.creatures.iter().flatten() {
            o[0] += 1.0;
            if c.kinematic {
                o[1] += 1.0;
            }
            o[2 + (c.nerves.mode as usize).min(6)] += 1.0;
        }
        self.out[..9].copy_from_slice(&o);
        9
    }

    /// Creature `id` stops moving where it is (it finishes its step and stands).
    pub fn creature_stop(&mut self, id: u32) {
        if let Some(c) = self.sim.creature(id) {
            c.nerves.want = None;
        }
    }

    /// Makes clip `clip` a loop (a walk, a run) that travels (tx, 0, tz) a cycle (m, the reference adult's)
    pub fn clip_loop(&mut self, clip: u32, tx: f32, tz: f32) {
        if let Some(c) = self.sim.clips.get_mut(clip as usize) {
            c.set_loop(Vector::new(tx, 0.0, tz));
        }
    }

    // ---- vehicles (vehicle.rs)

    /// A vehicle (0 a saloon, 1 a van, 2 a bicycle, 3 a motorbike) on the ground at (x, z) facing `heading`, moving at
    /// `speed` (m/s) and holding it; its driver brakes hard `brake_after` s after it strikes someone (< 0: drives on). A
    /// two-wheeler stands only while someone rides it (`ride`). Its id, or -1.
    pub fn vehicle_add(&mut self, kind: u32, x: f32, z: f32, heading: f32, speed: f32, brake_after: f32) -> i32 {
        use crate::vehicle::Kind;
        let k = match kind {
            1 => Kind::Van,
            2 => Kind::Bicycle,
            3 => Kind::Motorbike,
            _ => Kind::Saloon,
        };
        let Some(id) = self.sim.add_vehicle(k, x, z, heading, speed) else { return -1 };
        if let Some(v) = self.sim.vehicle(id) {
            v.brake_after = brake_after;
        }
        id as i32
    }

    /// Vehicle `id` holds `cruise` m/s (< 0: it rolls), brakes by `brake` (0..1) and turns its front wheels `steer` rad
    pub fn vehicle_drive(&mut self, id: u32, cruise: f32, brake: f32, steer: f32) {
        if let Some(v) = self.sim.vehicle(id) {
            v.cruise = cruise;
            v.brake = brake;
            v.steer = steer;
        }
    }

    /// A two-wheeler's rider steers for `heading` (rad about +y, 0 faces +z; NaN: `vehicle_drive`'s steer stands).
    pub fn vehicle_heading(&mut self, id: u32, heading: f32) {
        if let Some(v) = self.sim.vehicle(id) {
            if v.kind.two_wheels() {
                v.heading = heading;
            }
        }
    }

    /// Vehicle `id` into `out`: its speed (m/s), how long since it struck someone (s; -1 not yet), its speed then, where
    /// it is (x y z), its rider (0 none, 1 sitting still, 2 simulated on its holds), whether it is down, its lean (rad, +
    /// to its left). Returns the floats written (0: no such vehicle).
    pub fn vehicle_report(&mut self, id: u32) -> u32 {
        let Some(Some(v)) = self.sim.vehicles.get(id as usize) else { return 0 };
        let w = &self.sim.world;
        let (at, lean) = w.w.bodies.get(v.body).map_or((Vector::ZERO, 0.0), |b| {
            let r = b.position().rotation;
            (b.translation(), (r * Vector::Y).cross(Vector::Y).dot(r * Vector::Z).clamp(-1.0, 1.0).asin())
        });
        let since = if v.struck_t >= 0.0 { w.time as f32 - v.struck_t } else { -1.0 };
        let rider = self.sim.rides.iter().find(|r| r.vehicle == id).map_or(0.0, |r| if r.still() { 1.0 } else { 2.0 });
        self.out[..9].copy_from_slice(&[v.speed(w), since, v.struck_speed, at.x, at.y, at.z, rider, v.down as u32 as f32, lean]);
        9
    }

    /// Creature `creature` (a person) riding two-wheeler `vehicle` (ride.rs): seated on it, moving with it. False when it
    /// cannot (not a person, not a two-wheeler, already ridden, down, out cold).
    pub fn ride(&mut self, creature: u32, vehicle: u32) -> bool {
        self.sim.ride(creature, vehicle)
    }

    pub fn vehicle_remove(&mut self, id: u32) {
        self.sim.remove_vehicle(id);
    }

    /// (checks) creature `id`'s muscles without gravity's load given as torques
    pub fn creature_no_ff(&mut self, id: u32, on: bool) {
        if let Some(c) = self.sim.creature(id) {
            c.muscles.no_ff = on;
        }
    }
}

