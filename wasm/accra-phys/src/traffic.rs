// The street's vehicles and people near the player, in the physics. The street-life worker (wasm/accra-sim game.rs)
// writes after each of its steps the cars within 60 m of the player and the people within 40 m, with their places at
// its last two snapshots (the near list, src/game/link.ts); this stands a kinematic box at each car and a sensor at
// each person, from a fixed pool, moved every step between those two places as the page draws them, so what the
// player hits is where it is seen. In return, after each tick, the game says where the player and what else of the
// game's stands in the street are (obstacles), and the street's vehicles brake for them and its walkers step aside.
//
// A street car hit hard (the game vehicle's velocity changed by more than dmg.takeDv in the step) becomes the physics':
// a full vehicle (vehicle.rs) of its model, paint and place, given the share of the blow a body of its mass takes
// (the contact with the kinematic box stopped the game vehicle as a wall would; that is undone and the two exchange
// momentum along the contact's normal, as cars of their masses do), dented where it was struck (damage.rs), braking
// with its rear wheels locked until it stops; then parked where it came to rest, drawn by the game, until the player
// is far from it and it is out of view. A person a game vehicle runs into is the game's: an active ragdoll knocked
// over (character.rs, ragdoll.rs) with their look, handed back to the street once they have got up and stood a moment.
// The street worker is told of each (commands) and leaves out what the game has.
//
// Cost (perf-gate): a pool of NV_CAP kinematic boxes and NP_CAP kinematic sensors, made once; a step, one kinematic
// target each in use (kinematic bodies are not solved, a box costs only its contacts with what the game moves); per
// near list (20 a second) the pools matched to it (24 x 24 comparisons each). Taken cars: a vehicle each (four ray
// casts a step), at most WRECK_CAP. Nothing allocated per step.
use crate::character::{Character, State};
use crate::damage;
use crate::layout::*;
use crate::vehicle::{Vehicle, ROLE_MOTO, ROLE_QUAD};
use crate::world::{groups, Hit, Phys, DT, G_CHAR, G_DEBRIS, G_PEDS, G_RAGDOLL, G_SENSOR, G_TRAFFIC, G_VEHICLE};
use crate::{push_ev, Game, EV_DOWN, MODEL_REC};
use rapier3d::prelude::*;
use wasm_bindgen::prelude::*;

// the near list and the obstacles (wasm/accra-sim game.rs, src/game/link.ts: keep in step). An obstacle: east, north,
// its ground's height, the way it faces (unit east, north), half its length and width, its velocity (east, north), its
// kind (1 a vehicle, 2 a person, OK_THING), two unused, then the room round it (ROOM_*) beyond its faces ahead,
// behind, left and right of the way it faces (m; -1 not measured yet)
pub const OB_CAP: usize = 48;
pub const OB_REC: usize = 16;
pub const OB_LEN: usize = 4 + OB_CAP * OB_REC;
pub const NV_CAP: usize = 32;
pub const NV_REC: usize = 16;
pub const NP_CAP: usize = 24;
pub const NP_REC: usize = 24;
pub const NV_OFF: usize = 4;
pub const NP_OFF: usize = NV_OFF + NV_CAP * NV_REC;
pub const NEAR_LEN: usize = NP_OFF + NP_CAP * NP_REC;

/// commands to the street worker, CMD_REC floats each: what, the street's slot and key, then where (east, north,
/// height: for a take where it was, so the page can stop drawing the street's copy at once; for a person handed back
/// where they stand) and, handed back, their yaw (three's) and flags (GIVE_NO_LOAD: their head load fell off)
pub const CMD_REC: usize = 8;
pub const GIVE_NO_LOAD: f32 = 1.0;
/// CMD_GIVE_PERSON's flags: killed in the game (injury.rs): the street lets them go for good (wasm/accra-sim game.rs)
const GIVE_DEAD: f32 = 2.0;
/// someone killed lies where they fell until out of view and further than OWN_R (or KEEP_R), or this long (s) unseen
const DEAD_T: f32 = 90.0;
/// the bit of a street person's look that is their head load (wasm/accra-sim ped.rs dress: the optional parts' mask from
/// bit 9; the load is its 64, tools/npc/pack_models.py LOAD_BIT)
const LOOK_LOAD: u32 = 64 << 9;
/// a dropped load's mass (kg): a basin of oranges, a tray of bread, a bundle of cloth, a sack of charcoal
const LOAD_KG: f32 = 7.0;
/// a rider's helmet off their head: its middle above the head's joint (m, the rest pose's), its size as a ball (m) and
/// mass (kg)
const HELMET_UP: f32 = 0.11;
const HELMET_R: f32 = 0.14;
const HELMET_KG: f32 = 1.3;
/// a load stays on a falling head until the head tips past this (its up's height, cos 40 degrees) or for this long (s):
/// let go at once, the head had barely begun to move and the body was swept away from under it
const LOAD_TIP: f32 = 0.766;
const LOAD_HOLD: f32 = 0.3;
/// how much a dropped load's turning is held back (its goods shift and drag: it tumbles once or twice and lies)
const LOAD_SPIN_DAMP: f32 = 2.0;
/// the near list's ids of parked cars start here (wasm/accra-sim game.rs PARKED)
pub(crate) const PARKED: f32 = (1u32 << 23) as f32;
/// and those of the beaches' hired quads standing (rides.rs HIRE), below them the ridden ones
const HIRE: f32 = ((1u32 << 22) + (1 << 21)) as f32;
pub const CMD_TAKE_CAR: f32 = 1.0;
pub const CMD_TAKE_PERSON: f32 = 2.0;
pub const CMD_GIVE_PERSON: f32 = 3.0;
/// shots: whoever is within so far (the slot's place) of there runs
pub const CMD_ALARM: f32 = 4.0;
const CMD_CAP: usize = 32;

/// an obstacle that is a thing knocked down or loose in the street (a pole, a street light, a signal, a sign, a palm, a
/// kiosk: props.rs furniture): the street's vehicles go round it, onto the verge if they must, and its walkers too
/// (Kobina, 7 Nov 2026: "a car passed over a fallen electric pole")
const OK_THING: f32 = 3.0;
/// The room round a still obstacle, for whoever goes round it (wasm/accra-sim game.rs game_round): from each of its four
/// faces a thin box as long as the face and ROOM_EXT more each way, from ROOM_LO to ROOM_HI over its ground (over kerbs
/// and the ground's lumps, under nothing a car goes under), swept out to ROOM_MAX against what stands still: houses,
/// walls, poles, trees, signs. Measured for at most ROOM_PER_STEP obstacles a call, and kept (ROOM_CAP, a ring) while
/// the obstacle stays within ROOM_MOVED of where it was measured
const ROOM_MAX: f32 = 6.0;
const ROOM_EXT: f32 = 2.5;
const ROOM_LO: f32 = 0.25;
const ROOM_HI: f32 = 1.45;
const ROOM_PER_STEP: usize = 2;
const ROOM_CAP: usize = 64;
const ROOM_MOVED: f32 = 0.25;

/// the player's vehicle pushing a street car this long (s) takes it
const PUSH_T: f32 = 0.6;
// a person is knocked down by a game vehicle coming at more than rag.hitMin (1.5 m/s: tune.rs)
/// and nudged by one moving at more than this into them (m/s, about 1 km/h): taken as they would be knocked, as gently as
/// it came, their body then pushed by the car's. Slower than rag.hitMin the car drove through them (examples/knock.rs, 25
/// Oct 2026). A car touching someone at less is watched each step until it moves off into them or the touch ends
const NUDGE_V: f32 = 0.3;
/// a street car going faster than this (m/s, about 9 km/h) into someone of the street's knocks them down (street_hits)
const STREET_HIT_V: f32 = 2.5;
/// taken cars kept at most (the farthest goes for a new one)
const WRECK_CAP: usize = 8;
/// a taken car or person further than this from the player, out of view, is let go (m)
const KEEP_R: f32 = 150.0;
/// The car the player drove last stays where they left it until they have been further than MINE_R from it for MINE_T
/// (m, s) and it is out of view (Kobina, 31 Oct 2026: "I drove to a location parked, got down and explored around, came
/// back for the car I brought but it was gone (it shouldn't happen like that until I move far away for a very long
/// time)"): it was let go at KEEP_R, 150 m, like any other.
const MINE_R: f32 = 500.0;
const MINE_T: f32 = 600.0;
/// A vehicle of the game's nobody drives, further than FREEZE_R from the focus, is held still where it stands, its body
/// out of the world: the collision ring under it goes past 450 m (src/game/shared.ts COLLIDE_R 300 m and 150 m of slack)
/// and it would fall through the ground. Nearer than THAW_R with ground under it again, it is let go. (m)
const FREEZE_R: f32 = 260.0;
const THAW_R: f32 = 240.0;
/// people of the game's own (out of a jacked car, off a knocked okada: no street record to hand back to) out of view
/// and further than this go (m), and run from the player at this pace (m/s; walk: a rider got up from a fall)
const OWN_R: f32 = 45.0;
pub(crate) const FLEE_RUN: f32 = 5.2;
const FLEE_WALK: f32 = 1.5;
/// a person on their feet this long is handed back (s); the game draws them this much longer, until the street does
const BACK_T: f32 = 1.5;
const LEAVE_T: f32 = 0.15;
/// a near list older than this (s) is no longer believed: the colliders go
const STALE: f64 = 0.6;
/// the player on foot running into someone faster than this (m/s) knocks them (a sprint; a jog is stopped by them)
const RUN_INTO: f32 = 3.6;
/// the people's sensors: half the capsule's straight part, its radius, its middle over the feet
const P_HALF: f32 = 0.6;
const P_R: f32 = 0.32;
const P_MID: f32 = P_HALF + P_R;

#[derive(Clone, Copy)]
struct Pooled {
    body: RigidBodyHandle,
    col: ColliderHandle,
    /// the street's slot (-1: free) and key, the model its box is shaped for (cars), its record in the near list
    slot: i32,
    key: u32,
    model: i32,
    rec: usize,
    seen: bool,
    /// how long the player's vehicle has leant on it (s)
    push: f32,
    /// people: the game vehicle whose body is in their sensor without having taken them (-1: none)
    touch: i32,
}

/// a car the game has taken from the street, by the game's vehicle slot
#[derive(Clone, Copy, Default)]
pub struct Wreck {
    pub on: bool,
    /// its paint (the street's packed colour) and flags (2: a taxi), how long the game has had it
    pub paint: f32,
    pub flags: f32,
    age: f32,
    /// the one the player drove last (MINE_R), and how long they have been further than MINE_R from it (s)
    pub mine: bool,
    away: f32,
}

/// a person the game has taken from the street, by the game's person slot
#[derive(Clone, Copy, Default)]
pub struct Street {
    pub on: bool,
    slot: u32,
    key: u32,
    /// how they look (the street record's look, height, cloth colours, skin, face, footwear, build)
    pub look: [f32; 10],
    /// how long they have stood since getting up, and since they were handed back (below 0: not yet)
    up: f32,
    leave: f32,
    /// the load they carried on their head fell off it (drop_loads): handed back without it; and how long they have
    /// been down with it still on (s)
    dropped: bool,
    held: f32,
    /// someone of the game's own, not the street's (a jacked car's driver, a thrown rider): never handed back, gone once
    /// out of view past OWN_R; on their feet they go away from where `from` is (physics) at `pace` (m/s; 0 stand)
    pub own: bool,
    pub from: Vector,
    pub pace: f32,
    /// a car's driver, their look the street's drivers' (src/npc/driver.ts driverLook), made by the page from the look's
    /// first numbers: the car's paint, its model and 1 a woman
    pub drv: bool,
}

impl Street {
    /// someone of the game's own (`drv`: a car's driver, `look` their car's paint, model and sex), going from `from` at
    /// `pace` once on their feet
    pub(crate) fn own(look: [f32; 10], from: Vector, pace: f32, drv: bool) -> Street {
        Street { on: true, own: true, drv, look, from, pace, leave: -1.0, ..Street::default() }
    }
}

pub struct Traffic {
    /// the near list, written by the worker (traffic_near_ptr) when a new one comes
    pub near: Vec<f32>,
    pub obs: Vec<f32>,
    pub cmds: Vec<f32>,
    /// when the near list came (physics seconds), the time between them (s), whether any has
    t_arr: f64,
    interval: f32,
    live: bool,
    cars: Vec<Pooled>,
    walkers: Vec<Pooled>,
    /// recently taken (kind 0 car, 1 person; slot; key; when): the street leaves them out of its next list
    taken: [(u8, i32, u32, f64); 16],
    taken_at: usize,
    pub wreck: [Wreck; VEH_CAP],
    pub street: [Street; CHR_CAP],
    /// the player on foot's velocity the step before
    me_vel: Vector,
    /// the room measured round still obstacles (traffic_obstacles): whose (kind << 32 and its slot or body), where it
    /// stood, the room beyond its four faces; a ring
    room_key: [u64; ROOM_CAP],
    room_at: [Vector; ROOM_CAP],
    room_v: [[f32; 4]; ROOM_CAP],
    room_next: usize,
    /// the street people whose head load the game dropped lately (street_drops): their key and when, a ring
    drop_seen: [(u32, f64); 8],
    drop_next: usize,
}

impl Traffic {
    pub fn new() -> Traffic {
        Traffic {
            near: vec![0.0; NEAR_LEN],
            obs: vec![0.0; OB_LEN],
            cmds: Vec::with_capacity(CMD_CAP * CMD_REC),
            t_arr: -1e9,
            interval: 0.05,
            live: false,
            cars: Vec::with_capacity(NV_CAP),
            walkers: Vec::with_capacity(NP_CAP),
            taken: [(9, -1, 0, -1e9); 16],
            taken_at: 0,
            wreck: [Wreck::default(); VEH_CAP],
            street: [Street::default(); CHR_CAP],
            me_vel: Vector::ZERO,
            room_key: [u64::MAX; ROOM_CAP],
            room_at: [Vector::ZERO; ROOM_CAP],
            room_v: [[-1.0; 4]; ROOM_CAP],
            room_next: 0,
            drop_seen: [(u32::MAX, -1e9); 8],
            drop_next: 0,
        }
    }

    /// the pools, made once, all of it out of the world until wanted
    fn make(&mut self, ph: &mut Phys) {
        if !self.cars.is_empty() {
            return;
        }
        for k in 0..NV_CAP + NP_CAP {
            let body = ph.w.bodies.insert(RigidBodyBuilder::kinematic_position_based().translation(Vector::new(0.0, -1000.0, 0.0)).enabled(false).build());
            let col = if k < NV_CAP {
                // (a car of the street meets what the game moves, and the player on foot; nothing fixed, no other street car)
                ColliderBuilder::cuboid(2.2, 0.6, 0.9).collision_groups(groups(G_TRAFFIC, G_VEHICLE | G_CHAR | G_RAGDOLL | G_DEBRIS)).friction(0.5).build()
            } else {
                // (a person of the street: a sensor a game vehicle sets off)
                ColliderBuilder::capsule_y(P_HALF, P_R).translation(Vector::new(0.0, P_MID, 0.0)).sensor(true)
                    .collision_groups(groups(G_SENSOR, G_VEHICLE)).active_events(ActiveEvents::COLLISION_EVENTS).build()
            };
            let col = ph.w.colliders.insert_with_parent(col, body, &mut ph.w.bodies);
            if k >= NV_CAP {
                // (and a body the player on foot cannot walk through: only the character controller's casts meet it)
                ph.w.colliders.insert_with_parent(ColliderBuilder::capsule_y(P_HALF, P_R * 0.8).translation(Vector::new(0.0, P_MID, 0.0))
                    .collision_groups(groups(G_PEDS, G_CHAR)).build(), body, &mut ph.w.bodies);
            }
            for c in ph.w.bodies[body].colliders().to_vec() {
                if let Some(c) = ph.w.colliders.get_mut(c) {
                    c.set_enabled(false);
                }
            }
            let p = Pooled { body, col, slot: -1, key: 0, model: -1, rec: 0, seen: false, push: 0.0, touch: -1 };
            if k < NV_CAP { self.cars.push(p) } else { self.walkers.push(p) }
        }
    }

    fn mark_taken(&mut self, kind: u8, slot: i32, key: u32, now: f64) {
        self.taken[self.taken_at] = (kind, slot, key, now);
        self.taken_at = (self.taken_at + 1) % self.taken.len();
    }
    fn cmd(&mut self, r: [f32; CMD_REC]) {
        if self.cmds.len() < CMD_CAP * CMD_REC {
            self.cmds.extend_from_slice(&r);
        }
    }

    /// the street's cars near: their place in the pool, slot, body and model (train.rs)
    pub(crate) fn street_cars(&self) -> impl Iterator<Item = (usize, i32, RigidBodyHandle, usize)> + '_ { self.cars.iter().enumerate().filter(|(_, c)| c.slot >= 0).map(|(k, c)| (k, c.slot, c.body, c.model.max(0) as usize)) }
    /// the pooled car whose body this is
    pub fn car_of(&self, body: RigidBodyHandle) -> Option<usize> {
        self.cars.iter().position(|c| c.slot >= 0 && c.body == body)
    }
    /// the pooled person whose sensor this is
    fn walker_of(&self, col: ColliderHandle) -> Option<usize> {
        self.walkers.iter().position(|w| w.slot >= 0 && w.col == col)
    }
    /// pooled person `k` touched by game vehicle `vs` too gently to be taken: watched (Game::traffic_watch)
    pub(crate) fn watch(&mut self, k: usize, vs: usize) {
        self.walkers[k].touch = vs as i32;
    }

    /// a pooled body and its colliders in the world or out of it
    fn enable(ph: &mut Phys, p: &Pooled, on: bool) {
        let Some(b) = ph.w.bodies.get_mut(p.body) else { return };
        b.set_enabled(on);
        for k in 0..b.colliders().len() {
            let c = ph.w.bodies[p.body].colliders()[k];
            if let Some(c) = ph.w.colliders.get_mut(c) {
                c.set_enabled(on);
            }
        }
    }
    fn release(ph: &mut Phys, p: &mut Pooled) {
        p.slot = -1;
        p.touch = -1;
        Self::enable(ph, p, false);
    }

    /// A new near list has come: its cars and people matched to the pools (the same street slot and key keep their
    /// collider), new ones given free ones, those no longer listed let go.
    fn arrive(&mut self, ph: &mut Phys, models: &[f32]) {
        self.make(ph);
        let now = ph.time;
        if self.live {
            self.interval = (self.interval * 0.8 + (now - self.t_arr) as f32 * 0.2).clamp(0.03, 0.15);
        }
        self.t_arr = now;
        self.live = true;
        for (list, off, rec, cap, kind) in [(0usize, NV_OFF, NV_REC, NV_CAP, 0u8), (1, NP_OFF, NP_REC, NP_CAP, 1)] {
            let n = (self.near[list] as usize).min(cap);
            let pool = if list == 0 { &mut self.cars } else { &mut self.walkers };
            for p in pool.iter_mut() {
                p.seen = false;
            }
            for r in 0..n {
                let o = off + r * rec;
                let (slot, key) = (self.near[o] as i32, self.near[o + 1] as u32);
                if self.taken.iter().any(|t| t.0 == kind && t.1 == slot && t.2 == key && now - t.3 < 1.0) {
                    continue;
                }
                let pool = if list == 0 { &mut self.cars } else { &mut self.walkers };
                if let Some(p) = pool.iter_mut().find(|p| p.slot == slot && p.key == key) {
                    p.rec = r;
                    p.seen = true;
                    continue;
                }
                let Some(p) = pool.iter_mut().find(|p| p.slot < 0) else { continue };
                p.slot = slot;
                p.key = key;
                p.rec = r;
                p.seen = true;
                p.touch = -1;
                // (first placed where it is drawn now, so the step does not see it sweep there from where it last was)
                let near = &self.near[o..o + rec];
                let pose = if list == 0 { car_pose(ph, near, 0.0) } else { walker_pose(ph, near, 0.0) };
                if list == 0 {
                    let m = near[11] as i32;
                    if p.model != m {
                        p.model = m;
                        let t = models.get(m as usize * MODEL_REC..m as usize * MODEL_REC + MODEL_REC);
                        let (len, wid, hgt, wr) = t.map(|t| (t[1], t[2], t[3], t[6])).unwrap_or((4.4, 1.8, 1.45, 0.31));
                        let clear = (wr * 0.85).max(0.2);
                        if let Some(c) = ph.w.colliders.get_mut(p.col) {
                            c.set_shape(SharedShape::cuboid((len * 0.5 - 0.05).max(0.3), ((hgt - clear) * 0.5).max(0.2), (wid * 0.5 - 0.05).max(0.2)));
                            c.set_translation_wrt_parent(Vector::new(0.0, clear + (hgt - clear) * 0.5, 0.0));
                        }
                    }
                }
                Self::enable(ph, p, true);
                if let Some(b) = ph.w.bodies.get_mut(p.body) {
                    b.set_position(pose, true);
                    b.set_next_kinematic_position(pose);
                }
            }
            let pool = if list == 0 { &mut self.cars } else { &mut self.walkers };
            for p in pool.iter_mut() {
                if p.slot >= 0 && !p.seen {
                    Self::release(ph, p);
                }
            }
        }
    }

    /// Before a step: each pooled car and person where the page draws it at the step's end, between the near list's
    /// two places (a little past the newer while the next is late, as the page does)
    fn place(&mut self, ph: &mut Phys) {
        if !self.live {
            return;
        }
        let since = ph.time + DT as f64 - self.t_arr;
        if since > STALE {
            for p in self.cars.iter_mut().chain(self.walkers.iter_mut()) {
                if p.slot >= 0 {
                    Self::release(ph, p);
                }
            }
            self.live = false;
            return;
        }
        let a = (since as f32 / self.interval).min(1.2);
        for (list, pool) in [(0, &self.cars), (1, &self.walkers)] {
            for p in pool.iter() {
                if p.slot < 0 {
                    continue;
                }
                let pose = if list == 0 {
                    car_pose(ph, &self.near[NV_OFF + p.rec * NV_REC..NV_OFF + (p.rec + 1) * NV_REC], a)
                } else {
                    walker_pose(ph, &self.near[NP_OFF + p.rec * NP_REC..NP_OFF + (p.rec + 1) * NP_REC], a)
                };
                if let Some(b) = ph.w.bodies.get_mut(p.body) {
                    b.set_next_kinematic_position(pose);
                }
            }
        }
    }
}

impl Default for Traffic {
    fn default() -> Self {
        Self::new()
    }
}

/// a street car's pose `a` of the way from its last place to its newest: its ground point, turned by its yaw (the
/// street's model faces +Z under three's yaw; the physics' faces +X) and its climb
fn car_pose(ph: &Phys, r: &[f32], a: f32) -> Pose {
    let at = ph.to_phys((r[6] + (r[2] - r[6]) * a) as f64, (r[7] + (r[3] - r[7]) * a) as f64, (r[8] + (r[4] - r[8]) * a) as f64);
    let yaw = r[9] + (r[5] - r[9]) * a - std::f32::consts::FRAC_PI_2;
    Pose::from_parts(at, Rotation::from_rotation_y(yaw) * Rotation::from_rotation_z(r[14].atan()))
}

/// a street person's: their feet
fn walker_pose(ph: &Phys, r: &[f32], a: f32) -> Pose {
    Pose::from_translation(ph.to_phys((r[6] + (r[2] - r[6]) * a) as f64, (r[7] + (r[3] - r[7]) * a) as f64, (r[8] + (r[4] - r[8]) * a) as f64))
}

#[wasm_bindgen]
impl Game {
    /// where the worker writes a new near list (NEAR_LEN floats), then calls traffic_arrive
    pub fn traffic_near_ptr(&mut self) -> *mut f32 {
        self.traffic.near.as_mut_ptr()
    }
    pub fn traffic_arrive(&mut self) {
        self.traffic.arrive(&mut self.ph, &self.models);
        self.street_drops();
    }
    /// The obstacles for the street worker (OB_LEN floats at traffic_obs_ptr), written now: the player's vehicle or
    /// the player on foot first (the street's near list is about them), then the game's other vehicles and its people
    /// off their feet or not the player's, then the street furniture knocked loose (OK_THING), all within KEEP_R of the
    /// player; the physics' time after them. Each still one carries the room round it (ROOM_*), measured once where it
    /// lies. Returns how many (0: no player: the street carries on as if the game were off).
    /// Cost: a few products an obstacle (OB_CAP at most), a scan of the room ring each, and four box sweeps for each of
    /// at most ROOM_PER_STEP obstacles a call that has not been measured where it now stands (none while nothing moves).
    pub fn traffic_obstacles(&mut self) -> u32 {
        // (each: where, the way it faces, half length and width, velocity, kind, its ground, whose)
        let mut list = [(Vector::ZERO, Vector::X, 0.0f32, 0.0f32, Vector::ZERO, 0.0f32, 0.0f32, 0u64); OB_CAP];
        let mut n = 0usize;
        {
            let ph = &self.ph;
            let mut put = |t: Vector, f: Vector, hl: f32, hw: f32, v: Vector, kind: f32, ground: f32, key: u64| {
                if n < OB_CAP {
                    list[n] = (t, Vector::new(f.x, 0.0, f.z).normalize_or(Vector::X), hl, hw, v, kind, ground, key);
                    n += 1;
                }
            };
            let player_veh = if self.possessed >= 0 { self.vehicles.get(self.possessed as usize).and_then(|v| v.as_ref()) } else { None };
            let player_chr = if self.player >= 0 && self.possessed < 0 { self.chars.get(self.player as usize).and_then(|c| c.as_ref()) } else { None };
            let veh = |v: &Vehicle| {
                let b = &ph.w.bodies[v.body];
                let m = &self.models[v.model as usize * MODEL_REC..];
                (b.translation(), b.rotation() * Vector::X, m[1] * 0.5, m[2] * 0.5, b.linvel())
            };
            let chr = |c: &Character| {
                let at = c.ragdoll.as_ref().map(|r| ph.w.bodies[r.bodies[0]].translation() - Vector::new(0.0, 0.9, 0.0)).unwrap_or(c.pos);
                let size = if c.state == State::Animated { 0.35 } else { 0.9 };
                (at, Vector::new(c.heading.sin(), 0.0, c.heading.cos()), size, c.vel)
            };
            let me = if let Some(v) = player_veh {
                let (t, f, hl, hw, vel) = veh(v);
                put(t, f, hl, hw, vel, 1.0, t.y, 1 << 32 | self.possessed as u64);
                t
            } else if let Some(c) = player_chr {
                let (t, f, s, vel) = chr(c);
                put(t, f, s, s, vel, 2.0, t.y, 2 << 32 | self.player as u64);
                t
            } else {
                self.traffic.obs[0] = 0.0;
                return 0;
            };
            let near = |t: Vector| (t.x - me.x).powi(2) + (t.z - me.z).powi(2) < KEEP_R * KEEP_R;
            for (k, v) in self.vehicles.iter().enumerate() {
                let Some(v) = v else { continue };
                if k as i32 == self.possessed {
                    continue;
                }
                let (t, f, hl, hw, vel) = veh(v);
                if near(t) {
                    put(t, f, hl, hw, vel, 1.0, t.y, 1 << 32 | k as u64);
                }
            }
            for (k, c) in self.chars.iter().enumerate() {
                let Some(c) = c else { continue };
                if (k as i32 == self.player && self.possessed < 0) || c.state == State::Seated {
                    continue;
                }
                let (t, f, s, vel) = chr(c);
                if near(t) {
                    put(t, f, s, s, vel, 2.0, t.y, 2 << 32 | k as u64);
                }
            }
            // the street furniture knocked loose: its footprint on the ground from its shape's box as it lies (the
            // longest of the box's three axes over the ground the way it faces), its ground the box's lowest point
            for body in self.props.furniture() {
                let Some(b) = ph.w.bodies.get(body) else { continue };
                let Some(c) = b.colliders().first().and_then(|h| ph.w.colliders.get(*h)) else { continue };
                let pose = *c.position();
                let la = c.shape().compute_local_aabb();
                let (mid, he) = (la.center(), la.half_extents());
                let t = pose * mid;
                if !near(t) {
                    continue;
                }
                let axes = [pose.rotation * Vector::new(he.x, 0.0, 0.0), pose.rotation * Vector::new(0.0, he.y, 0.0), pose.rotation * Vector::new(0.0, 0.0, he.z)];
                let flat = |a: Vector| a.x * a.x + a.z * a.z;
                let long = axes.iter().copied().fold(Vector::ZERO, |m, a| if flat(a) > flat(m) { a } else { m });
                let f = Vector::new(long.x, 0.0, long.z).normalize_or(Vector::X);
                let g = Vector::new(f.z, 0.0, -f.x);
                let hl = axes.iter().map(|a| (a.x * f.x + a.z * f.z).abs()).sum::<f32>();
                let hw = axes.iter().map(|a| (a.x * g.x + a.z * g.z).abs()).sum::<f32>();
                put(t, f, hl.max(0.1), hw.max(0.1), b.linvel(), OK_THING, c.compute_aabb().mins.y, 3 << 32 | body.into_raw_parts().0 as u64);
            }
        }
        // the room round each still one: as measured where it stands now, or measured now (a few a call)
        let mut budget = ROOM_PER_STEP;
        let ph = &self.ph;
        let tr = &mut self.traffic;
        let o = &mut tr.obs;
        for (k, &(t, f, hl, hw, v, kind, ground, key)) in list.iter().take(n).enumerate() {
            let r = 4 + k * OB_REC;
            o[r..r + 12].copy_from_slice(&[(t.x as f64 + ph.ox) as f32, (ph.oy - t.z as f64) as f32, if kind == OK_THING { ground } else { t.y },
                f.x, -f.z, hl, hw, v.x, -v.z, kind, 0.0, 0.0]);
            let mut room = [-1.0f32; 4];
            if v.x * v.x + v.z * v.z < 0.25 && !(kind == 2.0 && hl < 0.5) {
                let flat = |a: Vector| Vector::new(a.x, 0.0, a.z);
                let seen = (0..ROOM_CAP).find(|&q| tr.room_key[q] == key);
                if let Some(q) = seen.filter(|&q| flat(tr.room_at[q] - t).length() < ROOM_MOVED) {
                    room = tr.room_v[q];
                } else if budget > 0 {
                    budget -= 1;
                    room = Self::room_round(ph, t, f, hl, hw, if kind == OK_THING { ground } else { t.y - 0.6 });
                    let q = seen.unwrap_or_else(|| {
                        let q = tr.room_next;
                        tr.room_next = (tr.room_next + 1) % ROOM_CAP;
                        q
                    });
                    tr.room_key[q] = key;
                    tr.room_at[q] = t;
                    tr.room_v[q] = room;
                }
            }
            o[r + 12..r + 16].copy_from_slice(&room);
        }
        o[0] = n as f32;
        o[1] = ph.time as f32;
        n as u32
    }

    /// The room beyond the four faces of a box on the ground (centre `t`, facing `f` over the ground, half length and
    /// width, its ground's height): ahead, behind, left and right (m, up to ROOM_MAX), against what stands still
    fn room_round(ph: &Phys, t: Vector, f: Vector, hl: f32, hw: f32, ground: f32) -> [f32; 4] {
        use rapier3d::parry::query::ShapeCastOptions;
        use rapier3d::parry::shape::Cuboid;
        let g = Vector::new(f.z, 0.0, -f.x);
        let rot = Rotation::from_rotation_y((-f.z).atan2(f.x));
        let mid = Vector::new(t.x, ground + (ROOM_LO + ROOM_HI) * 0.5, t.z);
        let hy = (ROOM_HI - ROOM_LO) * 0.5;
        let filter = QueryFilter::default().exclude_sensors().groups(groups(crate::world::G_ALL, crate::world::G_BUILDING | crate::world::G_PROP));
        let opts = ShapeCastOptions { max_time_of_impact: ROOM_MAX, target_distance: 0.0, stop_at_penetration: true, compute_impact_geometry_on_penetration: false };
        let mut out = [ROOM_MAX; 4];
        // (box local x along f, z along -g: the faces' boxes thin across the way they are swept)
        let sides = [(f, hl, Cuboid::new(Vector::new(0.04, hy, hw + ROOM_EXT))), (-f, hl, Cuboid::new(Vector::new(0.04, hy, hw + ROOM_EXT))),
            (g, hw, Cuboid::new(Vector::new(hl + ROOM_EXT, hy, 0.04))), (-g, hw, Cuboid::new(Vector::new(hl + ROOM_EXT, hy, 0.04)))];
        for (k, (dir, half, shape)) in sides.iter().enumerate() {
            let at = Pose::from_parts(mid + *dir * (*half + 0.06), rot);
            if let Some((_, hit)) = ph.w.cast_shape(&at, *dir, shape, opts, filter) {
                out[k] = hit.time_of_impact.clamp(0.0, ROOM_MAX);
            }
        }
        out
    }
    pub fn traffic_obs_ptr(&self) -> *const f32 {
        self.traffic.obs.as_ptr()
    }
    /// commands for the street worker since they were last read (CMD_REC floats each)
    pub fn traffic_cmd_ptr(&self) -> *const f32 {
        self.traffic.cmds.as_ptr()
    }
    pub fn traffic_cmd_len(&self) -> usize {
        self.traffic.cmds.len()
    }
    pub fn traffic_cmd_clear(&mut self) {
        self.traffic.cmds.clear();
    }
    /// each street people variant's skeleton (people.json), for the people the game takes
    pub fn set_skeletons(&mut self, s: &[u8]) {
        self.skels = s.to_vec();
    }
    /// the street's colliders in use: cars, people (for the overlay and the checks)
    pub fn traffic_counts(&self) -> u32 {
        let c = self.traffic.cars.iter().filter(|p| p.slot >= 0).count() as u32;
        let w = self.traffic.walkers.iter().filter(|p| p.slot >= 0).count() as u32;
        c | w << 8 | (self.traffic.wreck.iter().filter(|w| w.on).count() as u32) << 16
    }
}

impl Game {
    /// before the step: the street's colliders to where they are drawn, and the player's sensor made to feel them
    /// (kinematic against kinematic is off by default)
    pub(crate) fn traffic_place(&mut self) {
        self.traffic.place(&mut self.ph);
        // the player on foot running into someone of the street's: they stagger, or go down (the controller has stopped
        // the player against their body; how fast they came is the step before's)
        if let Some(Some(c)) = self.chars.get(self.player.max(0) as usize).filter(|_| self.player >= 0 && self.possessed < 0) {
            let (me, came) = (c.pos, self.traffic.me_vel);
            if c.state == State::Animated && came.length() > RUN_INTO {
                let hit = self.traffic.walkers.iter().position(|w| {
                    if w.slot < 0 {
                        return false;
                    }
                    let d = self.ph.w.bodies[w.body].translation() - me;
                    let flat = Vector::new(d.x, 0.0, d.z);
                    d.y.abs() < 1.0 && flat.length() < 0.3 + P_R + 0.15 && came.dot(flat.normalize_or(Vector::X)) > RUN_INTO
                });
                if let Some(k) = hit {
                    self.take_person_by(k, -1, came * 22.0, came * 0.3);
                }
            }
            self.traffic.me_vel = self.chars[self.player as usize].as_ref().map(|c| c.vel).unwrap_or(Vector::ZERO);
        }
        if let Some(Some(c)) = self.chars.get(self.player.max(0) as usize).filter(|_| self.player >= 0) {
            if let Some(col) = self.ph.w.colliders.get_mut(c.sensor) {
                let want = ActiveCollisionTypes::default() | ActiveCollisionTypes::KINEMATIC_KINEMATIC;
                if col.active_collision_types() != want {
                    col.set_active_collision_types(want);
                }
            }
        }
    }

    /// the street person whose sensor this is, run into by a game vehicle: the pooled person, the vehicle, and whether
    /// they are taken (after the contacts are read) or the touch is to be watched (too gentle yet)
    pub(crate) fn traffic_touch(&self, sensor: ColliderHandle, other: ColliderHandle) -> Option<(usize, usize, bool)> {
        let k = self.traffic.walker_of(sensor)?;
        let car = self.ph.w.colliders.get(other)?.parent()?;
        let vs = self.vehicles.iter().position(|v| v.as_ref().is_some_and(|v| v.body == car))?;
        Some((k, vs, self.runs_into(k, vs)))
    }

    /// game vehicle `vs` comes at pooled street person `k` hard enough to knock them, or moves into them at all
    fn runs_into(&self, k: usize, vs: usize) -> bool {
        let Some(v) = self.vehicles.get(vs).and_then(|v| v.as_ref()) else { return false };
        let w = &self.traffic.walkers[k];
        let r = &self.traffic.near[NP_OFF + w.rec * NP_REC..];
        let walk = Vector::new(r[2] - r[6], 0.0, r[7] - r[3]) / self.traffic.interval;
        let vel = self.ph.w.bodies[v.body].linvel();
        (vel - walk).length() > crate::tune::get(crate::tune::T::HitMin) || Vector::new(vel.x, 0.0, vel.z).length() > NUDGE_V
    }

    /// A game vehicle put down where a street car stands (a spawn, a reset): the street car goes, unhit, as a game
    /// clears the spot it puts a car on
    pub(crate) fn traffic_clear(&mut self, at: Vector, r: f32) {
        let now = self.ph.time;
        for k in 0..self.traffic.cars.len() {
            let mut p = self.traffic.cars[k];
            if p.slot < 0 {
                continue;
            }
            let t = self.ph.w.bodies[p.body].translation();
            if (t.x - at.x).powi(2) + (t.z - at.z).powi(2) < r * r {
                self.traffic.mark_taken(0, p.slot, p.key, now);
                let (e, n) = ((t.x as f64 + self.ph.ox) as f32, (self.ph.oy - t.z as f64) as f32);
                self.traffic.cmd([CMD_TAKE_CAR, p.slot as f32, p.key as f32, e, n, t.y, 0.0, 0.0]);
                Traffic::release(&mut self.ph, &mut p);
                self.traffic.cars[k] = p;
            }
        }
    }

    /// A street car struck hard by game vehicle `vs` (its collider `mine`, the contact `h`) becomes the physics':
    /// see the top of this file. False when it cannot be (no vehicle slot, an unknown model).
    pub(crate) fn take_car(&mut self, k: usize, vs: usize, mine: ColliderHandle, h: &Hit) -> bool {
        let pose = *self.ph.w.bodies[self.traffic.cars[k].body].position();
        let Some(slot) = self.adopt_car(k) else { return false };
        let v = self.vehicles[slot].as_ref().unwrap();
        let (vb, u2) = (v.body, v.vel_before);
        // the blow shared as two bodies of their masses share it: along the contact's normal, a little bounce
        let pb = self.vehicles[vs].as_ref().unwrap().body;
        let u1 = self.vehicles[vs].as_ref().unwrap().vel_before;
        let n = if mine == h.a { h.normal } else { -h.normal };
        let (m1, m2) = (self.ph.w.bodies[pb].mass(), self.ph.w.bodies[vb].mass());
        let vn = (u1 - u2).dot(n).max(0.0);
        let j = 1.15 * vn / (1.0 / m1 + 1.0 / m2);
        if let Some(b) = self.ph.w.bodies.get_mut(vb) {
            b.apply_impulse_at_point(n * j, h.point, true);
        }
        // (the player's car put back as it came, its turn too: the kinematic car had stopped it as a wall does and
        // turned it as a wall would, about the contact high on its body)
        let w1 = self.vehicles[vs].as_ref().unwrap().ang_before;
        if let Some(b) = self.ph.w.bodies.get_mut(pb) {
            let now = b.linvel();
            b.set_linvel(Vector::new(u1.x, now.y, u1.z), true);
            b.set_angvel(w1, true);
            b.apply_impulse_at_point(-n * j, h.point, true);
        }
        // (the taken car's turn and lift from the blow kept to their shares, as the player's is: lib.rs settle)
        self.settle(slot);
        // dented where it was struck, by how sharply its speed changed
        let inv = pose.inverse();
        let v = self.vehicles[slot].as_mut().unwrap();
        damage::add(&mut v.dents, inv * h.point, inv.rotation * n, j / m2);
        v.dented = true;
        if self.dent_ev.len() < 8 {
            self.dent_ev.push(slot as u32);
        }
        // (and hurt: its engine, its wheels, its tank: health.rs)
        self.health_hit(slot, h.mid, n, j / m2);
        // an okada's rider comes off it: a person of the game's where they sat, going as the bike went, struck by what
        // struck it (Kobina, 25 Oct 2026: "when you hit a bike with a car the physics ain't right": the rider is part of
        // the bike's model and stayed on it as it was shoved)
        // (a quad's always: once it is the game's nobody draws them on it)
        if self.vehicles[slot].as_ref().is_some_and(|v| v.rider && (v.role == ROLE_QUAD || v.role == ROLE_MOTO && crate::tune::on(crate::tune::T::RiderThrow))) {
            self.throw_rider(slot, u2, (u1 - u2).dot(n).max(0.0) * n);
        }
        true
    }

    /// Okada `slot`'s rider thrown off it: their body going at `base` (the bike's velocity before the blow) and struck
    /// at `hit` (what the blow added); the bike left riderless. The same one who rode it (Kobina, 31 Oct 2026: "when I
    /// knock down a motor rider, the person that falls is different, swapped for another somehow": a man of the street's
    /// picked by where the bike was, in some passer-by's clothes): the drivers' man (set_drivers) in the rider's shirt,
    /// trousers and skin (the page colours them from the bike's model and paint: src/game/draw.ts riderLook), the
    /// helmet off their head as they go (a loose body drawn with the bike's own helmet, props.rs KIND_HELMET); once up
    /// they walk off. Someone of the game's own, gone once out of sight.
    pub(crate) fn throw_rider(&mut self, slot: usize, base: Vector, hit: Vector) {
        let Some(v) = self.vehicles[slot].as_mut() else { return };
        v.rider = false;
        v.ridden = false;
        let model = v.model;
        // (a quad's rider: a man or a woman, bareheaded, in the look the beach drew them in: src/npc/driver.ts)
        let quad = v.role == ROLE_QUAD;
        let woman = quad && self.traffic.wreck[slot].on && self.traffic.wreck[slot].flags as u32 & 8 != 0;
        let Some(a) = self.anim.as_ref() else { return };
        let b = &self.ph.w.bodies[v.body];
        let (pose, at) = (*b.position(), b.translation());
        let f = pose.rotation * Vector::X;
        let Some(k) = self.chars.iter().position(|c| c.is_none()) else { return };
        let pick = (at.x.to_bits() ^ at.z.to_bits()) as usize;
        let variant = if self.drivers[woman as usize] != 255 { self.drivers[woman as usize] as u32 } else { self.riders.get(pick % self.riders.len().max(1)).copied().unwrap_or(0) as u32 };
        let skel = self.skels.get(variant as usize).copied().unwrap_or(0) as usize;
        // (their feet where they would stand astride its seat, a little up: the hips come out at the seat's height)
        let feet = at + pose.rotation * Vector::new(-0.15, 0.2, 0.0);
        let mut c = Character::new(&mut self.ph, skel, variant, feet, f.x.atan2(f.z));
        c.step(&mut self.ph, a, &self.gaits, Vector::ZERO);
        // (the helmet where the head is as they leave the seat, going as the head goes, tossed up and spinning)
        let turn = Rotation::from_rotation_y(c.yaw);
        let head = c.pose.rot[crate::anim::HEAD];
        let hat = c.root + turn * (c.pose.pos[crate::anim::HEAD] + head * Vector::new(0.0, HELMET_UP, 0.0));
        let hrot = (turn * head * Rotation::from_rotation_y(-std::f32::consts::FRAC_PI_2)).normalize();
        c.knock(&mut self.ph, a, Vector::ZERO, base);
        if let Some(r) = c.ragdoll.as_mut() {
            r.strike(&mut self.ph, hit);
        }
        c.hit_by = -1;
        self.chars[k] = Some(c);
        let paint = if self.traffic.wreck[slot].on { self.traffic.wreck[slot].paint } else { 0.0 };
        let mut look = [0.0; 10];
        look[..5].copy_from_slice(&[paint, model as f32, woman as u32 as f32, !quad as u32 as f32, slot as f32]);
        // (they walk off from where the blow came)
        self.traffic.street[k] = Street::own(look, at - hit.normalize_or_zero() * 3.0, FLEE_WALK, true);
        let id = self.load_id;
        if !quad {
        self.load_id = self.load_id.wrapping_add(1) & 0xFF_FFFF;
        let spin = Vector::new(hit.z, 3.0, -hit.x) * 0.6;
        let meets = crate::world::G_ALL & !(G_RAGDOLL | G_CHAR | G_SENSOR | G_PEDS);
        self.props.loose(&mut self.ph, SharedShape::ball(HELMET_R), Pose::IDENTITY, hat, hrot, HELMET_KG, base + hit * 0.8 + Vector::new(0.0, 2.0, 0.0), spin,
            crate::props::KIND_HELMET, model as f32, slot as f32, id as f32, 0.0, meets, 0.8);
        }
        push_ev(&mut self.ev, [EV_DOWN, k as f32, -1.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
        self.injure(k, Vector::new(hit.x, 0.0, hit.z).length(), -1);
    }

    /// Street car `k` becomes the physics': a vehicle of its model, paint and place, going as it went, the street told.
    /// Its slot, a free one or (at the cap of taken cars, or none free) the farthest taken car nobody drives; None when
    /// there is none or its model is unknown.
    pub(crate) fn adopt_car(&mut self, k: usize) -> Option<usize> {
        let p = self.traffic.cars[k];
        let r: [f32; NV_REC] = self.traffic.near[NV_OFF + p.rec * NV_REC..NV_OFF + (p.rec + 1) * NV_REC].try_into().unwrap();
        let m = r[11] as usize;
        if p.slot < 0 || (m + 1) * MODEL_REC > self.models.len() {
            return None;
        }
        let pose = *self.ph.w.bodies[p.body].position();
        let wrecks = self.traffic.wreck.iter().filter(|w| w.on).count();
        let mut slot = self.vehicles.iter().position(|v| v.is_none()).filter(|_| wrecks < WRECK_CAP);
        if slot.is_none() {
            let far = (0..VEH_CAP).filter(|&s| self.traffic.wreck[s].on && !self.traffic.wreck[s].mine && s as i32 != self.possessed && self.vehicles[s].is_some())
                .max_by(|&a, &b| {
                    let d = |s: usize| (self.ph.w.bodies[self.vehicles[s].as_ref().unwrap().body].translation() - pose.translation).length();
                    d(a).total_cmp(&d(b))
                });
            if let Some(s) = far {
                self.vehicle_remove(s as u32);
                self.traffic.wreck[s].on = false;
                slot = Some(s);
            }
        }
        let slot = slot?;
        let t = &self.models[m * MODEL_REC..(m + 1) * MODEL_REC];
        let t_role = t[0] as u32;
        let f = pose.rotation * Vector::X;
        let mut v = Vehicle::new(&mut self.ph, m as u32, t[0] as u32, t[1], t[2], t[3], t[4], t[5], t[6], t[7], pose.translation, (-f.z).atan2(f.x), Some(&t[12..19]));
        let u2 = Vector::new(f.x, 0.0, f.z).normalize_or(Vector::X) * r[10];
        v.vel_before = u2;
        if let Some(b) = self.ph.w.bodies.get_mut(v.body) {
            b.set_rotation(pose.rotation, true);
            b.set_linvel(u2, true);
        }
        // (a street okada comes with its rider on it; a car of the traffic with its driver at the wheel and its engine
        // running, a parked one empty: wasm/accra-sim game.rs lists the parked from PARKED)
        let parked = r[0] >= PARKED || (v.role == ROLE_QUAD && r[0] >= HIRE);
        v.rider = v.role == ROLE_MOTO || (v.role == ROLE_QUAD && !parked);
        v.driver = !parked && v.role != ROLE_MOTO && v.role != ROLE_QUAD;
        v.running = !parked;
        // (how old it is and how dirty, as the street drew it; its tank by who it is: health.rs)
        v.health = self.health_new(m, t_role, r[12], r[13] as u32 & 2 != 0, p.key);
        self.life.forget(slot);
        self.vehicles[slot] = Some(v);
        self.traffic.wreck[slot] = Wreck { on: true, paint: r[12], flags: r[13], ..Wreck::default() };
        let now = self.ph.time;
        self.traffic.mark_taken(0, p.slot, p.key, now);
        let (e, n) = ((pose.translation.x as f64 + self.ph.ox) as f32, (self.ph.oy - pose.translation.z as f64) as f32);
        self.traffic.cmd([CMD_TAKE_CAR, p.slot as f32, p.key as f32, e, n, pose.translation.y, 0.0, 0.0]);
        let mut p = p;
        Traffic::release(&mut self.ph, &mut p);
        self.traffic.cars[k] = p;
        Some(slot)
    }

    /// the street's parked cars near by, each by its number there (adopt_car), its model and where it stands
    pub(crate) fn parked(&self) -> impl Iterator<Item = (usize, u32, Pose)> + '_ {
        self.traffic.cars.iter().enumerate().filter(|(_, p)| p.slot >= 0).filter_map(|(k, p)| {
            let r = &self.traffic.near[NV_OFF + p.rec * NV_REC..];
            (r[0] >= PARKED).then(|| (k, r[11] as u32, *self.ph.w.bodies[p.body].position()))
        })
    }

    /// The street car nearest the player's feet within `radius` of its side that has (nearly) stopped, taken for the
    /// player to get into (F): its new slot and how far it was
    pub(crate) fn street_car_near(&mut self, me: Vector, radius: f32) -> Option<(usize, f32)> {
        let mut best = (usize::MAX, f32::MAX);
        for (k, p) in self.traffic.cars.iter().enumerate() {
            if p.slot < 0 {
                continue;
            }
            let r = &self.traffic.near[NV_OFF + p.rec * NV_REC..];
            // (a quad somebody is riding is not there to take)
            if r[0] < HIRE && self.models.get(r[11] as usize * MODEL_REC).is_some_and(|&x| x as u32 == ROLE_QUAD) {
                continue;
            }
            let len = self.models.get(r[11] as usize * MODEL_REC + 1).copied().unwrap_or(4.4);
            let t = self.ph.w.bodies[p.body].translation();
            let d = Vector::new(t.x - me.x, 0.0, t.z - me.z).length() - len * 0.5;
            if r[10].abs() < 2.0 && d < radius && d < best.1 {
                best = (k, d);
            }
        }
        if best.0 == usize::MAX {
            return None;
        }
        self.adopt_car(best.0).map(|s| (s, best.1))
    }

    /// The player's vehicle leaning on a street car (a push at walking pace: too gentle a contact to take it) for more
    /// than PUSH_T: it is taken, and gives (it was a wall to a slow push before)
    pub(crate) fn traffic_push(&mut self) {
        let Some(v) = self.vehicles.get(self.possessed.max(0) as usize).and_then(|v| v.as_ref()).filter(|_| self.possessed >= 0) else {
            for p in self.traffic.cars.iter_mut() {
                p.push = 0.0;
            }
            return;
        };
        let pressing = v.drive.throttle > 0.2 || v.drive.brake > 0.2;
        let Some(&col) = self.ph.w.bodies[v.body].colliders().first() else { return };
        let mut take = usize::MAX;
        for (k, p) in self.traffic.cars.iter_mut().enumerate() {
            let touching = p.slot >= 0 && pressing && self.ph.w.contact_pair(col, p.col).is_some_and(|c| c.has_any_active_contact());
            p.push = if touching { p.push + DT } else { 0.0 };
            if p.push > PUSH_T {
                take = k;
            }
        }
        if take != usize::MAX {
            self.adopt_car(take);
        }
    }

    /// Someone of the street's near the player let their head load go (wasm/accra-sim ped.rs drop_load: running from a
    /// vehicle, or bracing for one; Kobina's list, 7 Nov 2026: "Drop and Discard"): it falls from their head as a loose
    /// body the load's size (set_loads), tossed on as they went, drawn with their model (src/game/draw.ts: their look found
    /// in the street's snapshot by where it fell, its slot -1). Once a person (by key) a few seconds. A test of a float a
    /// person of the near list, when it comes.
    fn street_drops(&mut self) {
        let n = (self.traffic.near[1] as usize).min(NP_CAP);
        let now = self.ph.time;
        for k in 0..n {
            let r: [f32; NP_REC] = self.traffic.near[NP_OFF + k * NP_REC..NP_OFF + (k + 1) * NP_REC].try_into().unwrap();
            if r[23] < 0.5 {
                continue;
            }
            let key = r[1] as u32;
            if self.traffic.drop_seen.iter().any(|&(k2, t)| k2 == key && now - t < 3.0) {
                continue;
            }
            self.traffic.drop_seen[self.traffic.drop_next] = (key, now);
            self.traffic.drop_next = (self.traffic.drop_next + 1) % self.traffic.drop_seen.len();
            let variant = r[11] as usize;
            let l = self.loads.get(variant).copied().unwrap_or([0.0; 6]);
            if l[3] <= 0.0 {
                continue;
            }
            let scale = if r[12] > 0.2 { r[12] } else { 1.0 };
            let rot = Rotation::from_rotation_y(r[5]);
            let feet = self.ph.to_phys(r[2] as f64, r[3] as f64, r[4] as f64);
            let at = feet + rot * (Vector::new(l[0], l[1], l[2]) * scale);
            let vel = rot * Vector::new(0.4, 0.7, 1.2);
            let spin = rot * Vector::new(1.8, 0.0, -0.8);
            let id = self.load_id;
            self.load_id = self.load_id.wrapping_add(1) & 0xFF_FFFF;
            let skel = self.skels.get(variant).copied().unwrap_or(0) as f32;
            let meets = crate::world::G_ALL & !(G_RAGDOLL | G_CHAR | G_SENSOR | G_PEDS);
            self.props.loose(&mut self.ph, SharedShape::cuboid(l[3] * scale, l[4] * scale, l[5] * scale), Pose::IDENTITY, at, rot, LOAD_KG, vel, spin,
                crate::props::KIND_LOAD, variant as f32, -1.0, id as f32, skel, meets, LOAD_SPIN_DAMP);
        }
    }

    /// The street's vehicles run into the street's people too (Kobina, 7 Nov 2026: "NPC vehicles don't knock down NPCs
    /// they pass through them"): both are kinematic here, moved by the street, and kinematic bodies do not meet. So each
    /// step a street car going faster than STREET_HIT_V with someone of the street's within its body's box (and a
    /// little room) ahead of its middle takes them as a game car's blow does, struck at its velocity from its middle;
    /// the street's drivers hold back for them where they lie (game.rs obstacles). One a step at most.
    /// Cost: a few products a pair of the pools (NV_CAP x NP_CAP at most), skipped for cars standing or creeping.
    fn street_hits(&mut self) {
        let mut hit: Option<(usize, Vector, Vector)> = None;
        'cars: for c in self.traffic.cars.iter() {
            if c.slot < 0 {
                continue;
            }
            let r = &self.traffic.near[NV_OFF + c.rec * NV_REC..];
            let speed = r[10];
            if speed < STREET_HIT_V {
                continue;
            }
            let m = (r[11] as usize) * MODEL_REC;
            let (hl, hw) = (self.models.get(m + 1).copied().unwrap_or(4.4) * 0.5, self.models.get(m + 2).copied().unwrap_or(1.8) * 0.5);
            let b = &self.ph.w.bodies[c.body];
            let (t, f) = (b.translation(), b.rotation() * Vector::X);
            let f = Vector::new(f.x, 0.0, f.z).normalize_or(Vector::X);
            let g = Vector::new(f.z, 0.0, -f.x);
            for (k, w) in self.traffic.walkers.iter().enumerate() {
                if w.slot < 0 {
                    continue;
                }
                let d = self.ph.w.bodies[w.body].translation() - t;
                let (along, lat) = (d.x * f.x + d.z * f.z, d.x * g.x + d.z * g.z);
                if d.y.abs() < 1.2 && along > 0.0 && along < hl + 0.3 && lat.abs() < hw + 0.25 {
                    hit = Some((k, f * speed, t));
                    break 'cars;
                }
            }
        }
        let Some((k, vel, from)) = hit else { return };
        let Some(slot) = self.adopt_person(k) else { return };
        let Some(a) = self.anim.as_ref() else { return };
        let mut down = false;
        if let Some(Some(c)) = self.chars.get_mut(slot) {
            down = c.struck(&mut self.ph, a, &self.gaits, vel, from);
            c.hit_by = -1;
        }
        if down {
            push_ev(&mut self.ev, [EV_DOWN, slot as f32, -1.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
            self.injure(slot, vel.length(), -1);
        }
    }

    /// After the step's contacts: the street people a game vehicle touched too gently to take are taken once it moves
    /// into them, and let be once it is out of them; and those a street car runs into are knocked down (street_hits)
    pub(crate) fn traffic_watch(&mut self) {
        self.street_hits();
        for k in 0..self.traffic.walkers.len() {
            let w = self.traffic.walkers[k];
            if w.touch < 0 {
                continue;
            }
            let car = self.vehicles.get(w.touch as usize).and_then(|v| v.as_ref()).and_then(|v| self.ph.w.bodies[v.body].colliders().first().copied());
            let inside = w.slot >= 0 && car.is_some_and(|c| self.ph.w.intersection_pair(w.col, c) == Some(true));
            if !inside {
                self.traffic.walkers[k].touch = -1;
            } else if self.runs_into(k, w.touch as usize) {
                self.traffic.walkers[k].touch = -1;
                self.take_person(k, w.touch as usize);
            }
        }
    }

    /// A street person run into by game vehicle `vs` becomes the game's: a person of their variant where they were,
    /// walking as they were, knocked over by the vehicle as the game's own people are. False when it cannot be.
    pub(crate) fn take_person(&mut self, k: usize, vs: usize) -> bool {
        let b = &self.ph.w.bodies[self.vehicles[vs].as_ref().unwrap().body];
        let (vel, from) = (b.linvel(), b.translation());
        let Some(slot) = self.adopt_person(k) else { return false };
        let Some(a) = self.anim.as_ref() else { return false };
        let mut down = false;
        if let Some(Some(c)) = self.chars.get_mut(slot) {
            down = c.struck(&mut self.ph, a, &self.gaits, vel, from);
            c.hit_by = vs as i32;
        }
        if down {
            push_ev(&mut self.ev, [EV_DOWN, slot as f32, vs as f32, 0.0, 0.0, 0.0, 0.0, 0.0]);
            // (killed, by the blow's odds: injury.rs)
            self.injure(slot, Vector::new(vel.x, 0.0, vel.z).length(), vs as i32);
        }
        true
    }

    /// the same, knocked by `by` (a vehicle's slot, -1 the player on foot) with an impulse at the chest (N s) and a
    /// velocity for the whole body (m/s)
    fn take_person_by(&mut self, k: usize, by: i32, impulse: Vector, extra: Vector) -> bool {
        let Some(slot) = self.adopt_person(k) else { return false };
        let Some(a) = self.anim.as_ref() else { return false };
        if let Some(Some(c)) = self.chars.get_mut(slot) {
            c.knock(&mut self.ph, a, impulse, extra);
            c.hit_by = by;
        }
        push_ev(&mut self.ev, [EV_DOWN, slot as f32, by as f32, 0.0, 0.0, 0.0, 0.0, 0.0]);
        true
    }

    /// Street person `k` becomes the game's on their feet, standing where they walked (road rage: rage.rs), handed back
    /// as the people knocked over are once they have stood a while. Their slot, or None.
    pub(crate) fn take_person_standing(&mut self, k: usize) -> Option<usize> {
        self.adopt_person(k)
    }

    /// street person `k` of the pool, when there is one: their feet (physics), how they walk (m/s), their key
    pub(crate) fn street_walker(&self, k: usize) -> Option<(Vector, Vector, u32)> {
        let w = self.traffic.walkers.get(k).filter(|w| w.slot >= 0)?;
        let r = &self.traffic.near[NP_OFF + w.rec * NP_REC..];
        let walk = Vector::new(r[2] - r[6], 0.0, r[7] - r[3]) / self.traffic.interval;
        Some((self.ph.w.bodies[w.body].translation(), walk, w.key))
    }
    /// the skeleton of street person `k` of the pool (people.json)
    pub(crate) fn walker_skel(&self, k: usize) -> usize {
        let w = &self.traffic.walkers[k];
        let v = self.traffic.near[NP_OFF + w.rec * NP_REC + 11] as usize;
        self.skels.get(v).copied().unwrap_or(0) as usize
    }
    /// person `s` of the game's is not done: not handed back to the street yet
    pub(crate) fn street_busy(&mut self, s: usize) {
        self.traffic.street[s].up = 0.0;
    }
    /// the street told of shots at `at` (physics), heard `far` off
    pub(crate) fn alarm_street(&mut self, at: Vector, far: f32) {
        let (e, n) = ((at.x as f64 + self.ph.ox) as f32, (self.ph.oy - at.z as f64) as f32);
        self.traffic.cmd([CMD_ALARM, far, 0.0, e, n, at.y, 0.0, 0.0]);
    }
    /// the street told that its parked car at `at` (physics) has its alarm going for `secs`: an alarm of less than nothing far off (wasm/accra-sim game.rs alarm)
    pub(crate) fn street_rings(&mut self, at: Vector, secs: f32) {
        let (e, n) = ((at.x as f64 + self.ph.ox) as f32, (self.ph.oy - at.z as f64) as f32);
        self.traffic.cmd([CMD_ALARM, -secs, 0.0, e, n, at.y, 0.0, 0.0]);
    }
    /// street car `k` of the pool: its model, its paint (the street's packed colour) and whether it is a taxi
    pub(crate) fn street_look(&self, k: usize) -> Option<(u32, f32, bool)> {
        let p = self.traffic.cars.get(k).filter(|p| p.slot >= 0)?;
        let r = &self.traffic.near[NV_OFF + p.rec * NV_REC..];
        Some((r[11] as u32, r[12], r[13] as u32 & 2 != 0))
    }
    pub(crate) fn street_walkers(&self) -> usize {
        self.traffic.walkers.len()
    }

    /// street car `k` of the pool, when there is one: its ground point (physics), its velocity, half its length and width
    pub(crate) fn street_car(&self, k: usize) -> Option<(Vector, Vector, (f32, f32))> {
        let p = self.traffic.cars.get(k).filter(|p| p.slot >= 0)?;
        let r = &self.traffic.near[NV_OFF + p.rec * NV_REC..];
        let b = &self.ph.w.bodies[p.body];
        let f = b.rotation() * Vector::X;
        let m = r[11] as usize * MODEL_REC;
        let (len, wid) = self.models.get(m + 1..m + 3).map(|t| (t[0], t[1])).unwrap_or((4.4, 1.8));
        Some((b.translation(), Vector::new(f.x, 0.0, f.z).normalize_or(Vector::X) * r[10], (len * 0.5, wid * 0.5)))
    }
    pub(crate) fn street_cars(&self) -> usize {
        self.traffic.cars.len()
    }

    /// Street person `k` as a person of the game's, of their variant and look, where they were, walking as they were;
    /// the street told. Their slot, or None (no slot free, nobody there).
    fn adopt_person(&mut self, k: usize) -> Option<usize> {
        let a = self.anim.as_ref()?;
        let w = self.traffic.walkers[k];
        if w.slot < 0 {
            return None;
        }
        let slot = self.chars.iter().position(|c| c.is_none())?;
        let r: [f32; NP_REC] = self.traffic.near[NP_OFF + w.rec * NP_REC..NP_OFF + (w.rec + 1) * NP_REC].try_into().unwrap();
        let variant = r[11] as u32;
        let skel = self.skels.get(variant as usize).copied().unwrap_or(0) as usize;
        let feet = self.ph.w.bodies[w.body].translation();
        let walk = Vector::new(r[2] - r[6], 0.0, r[7] - r[3]) / self.traffic.interval;
        let mut c = Character::new(&mut self.ph, skel, variant, feet, r[5]);
        // (a step of their walk first, so a ragdoll starts from a pose and a pace)
        c.vel = walk;
        c.step(&mut self.ph, a, &self.gaits, walk);
        self.chars[slot] = Some(c);
        let mut look = [0.0; 10];
        look[0] = r[13];
        look[1] = r[12];
        look[2..10].copy_from_slice(&r[14..22]);
        self.traffic.street[slot] = Street { on: true, slot: w.slot as u32, key: w.key, look, up: 0.0, leave: -1.0, ..Street::default() };
        let now = self.ph.time;
        self.traffic.mark_taken(1, w.slot, w.key, now);
        let (e, n) = ((feet.x as f64 + self.ph.ox) as f32, (self.ph.oy - feet.z as f64) as f32);
        self.traffic.cmd([CMD_TAKE_PERSON, w.slot as f32, w.key as f32, e, n, feet.y, 0.0, 0.0]);
        let mut w = w;
        Traffic::release(&mut self.ph, &mut w);
        self.traffic.walkers[k] = w;
        Some(slot)
    }

    /// Someone taken from the street knocked down with a load on their head: it leaves the head (Kobina, 30 Oct 2026:
    /// "carrying things, fall with their things stuck on their heads"; it was part of their model, skinned to the head,
    /// and went down with it). It rides the head as the fall begins, until the head tips (LOAD_TIP, LOAD_HOLD), then
    /// goes as a loose body the load's size (set_loads: a box round it) from where it sat on the head, turned as the
    /// head was, at the head's velocity tossed a little; drawn with the person's own model (src/game/draw.ts). The person
    /// is drawn without it from then on and handed back to the street without it. Nothing when nobody taken carries
    /// one: a test of a few bits a person a step.
    /// Only someone taken off the street's pavements carries one. Someone of the game's own (a jacked car's driver, a
    /// thrown okada rider) never does: their look's first number is their vehicle's paint, not a street look, and a
    /// white or silver paint has the load's bit set (Kobina, 7 Nov 2026: "some white bag like things appears out of
    /// nowhere ... one of those things came out of the car"; "only walking people can carry bag loads").
    pub(crate) fn drop_loads(&mut self) {
        for s in 0..CHR_CAP {
            let st = self.traffic.street[s];
            if !st.on || st.own || st.drv || (st.look[0] as u32) & LOOK_LOAD == 0 {
                continue;
            }
            let (Some(a), Some(Some(c))) = (self.anim.as_ref(), self.chars.get(s)) else { continue };
            let Some(r) = c.ragdoll.as_ref().filter(|_| c.state == State::Down) else { continue };
            // (on the head while the head is upright, a moment)
            let hb = &self.ph.w.bodies[r.bodies[3]];
            self.traffic.street[s].held += DT;
            if (hb.rotation() * Vector::Y).y > LOAD_TIP && st.held < LOAD_HOLD {
                continue;
            }
            let l = self.loads.get(c.variant as usize).copied().unwrap_or([0.0; 6]);
            if l[3] > 0.0 {
                // where it sat: the head's turn about its joint, as the model's skin puts it
                let h = a.heads[c.skel.min(a.heads.len() - 1)][crate::anim::HEAD];
                let turn = Rotation::from_rotation_y(c.yaw);
                let head = c.pose.rot[crate::anim::HEAD];
                let at = c.root + turn * (c.pose.pos[crate::anim::HEAD] + head * (Vector::new(l[0], l[1], l[2]) - h));
                let rot = (turn * head).normalize();
                let (vel, spin) = (hb.linvel() + Vector::new(0.0, 0.8, 0.0), hb.angvel() * 0.5 + Vector::new(1.5, 0.0, -1.0));
                // (a box even for a round basin: a cylinder landed on its rim and rolled off down the street like a coin)
                let shape = SharedShape::cuboid(l[3], l[4], l[5]);
                let id = self.load_id;
                self.load_id = self.load_id.wrapping_add(1) & 0xFF_FFFF;
                // (not against the body it fell from: it starts where the head is)
                let meets = crate::world::G_ALL & !(G_RAGDOLL | G_CHAR | G_SENSOR | G_PEDS);
                self.props.loose(&mut self.ph, shape, Pose::IDENTITY, at, rot, LOAD_KG, vel, spin, crate::props::KIND_LOAD, c.variant as f32, s as f32, id as f32,
                    c.skel as f32, meets, LOAD_SPIN_DAMP);
            }
            self.traffic.street[s].look[0] = ((st.look[0] as u32) & !LOOK_LOAD) as f32;
            self.traffic.street[s].dropped = true;
        }
    }

    /// Vehicles of the game's nobody drives held still far from the focus (FREEZE_R), and let go again near it once there
    /// is ground under them: a few comparisons a vehicle a step, a ray for one held still and near
    fn park_far(&mut self, focus: Vector) {
        let board = self.board.map(|b| b.slot as i32).unwrap_or(-1);
        for s in 0..self.vehicles.len() {
            let Some(v) = self.vehicles[s].as_ref() else { continue };
            if s as i32 == self.possessed || s as i32 == board {
                if v.frozen {
                    self.thaw(s);
                }
                continue;
            }
            let t = self.ph.w.bodies[v.body].translation();
            let d = Vector::new(t.x - focus.x, 0.0, t.z - focus.z).length();
            if !v.frozen && d > FREEZE_R {
                let body = v.body;
                if let Some(b) = self.ph.w.bodies.get_mut(body) {
                    b.set_linvel(Vector::ZERO, false);
                    b.set_angvel(Vector::ZERO, false);
                    b.set_enabled(false);
                }
                self.vehicles[s].as_mut().unwrap().frozen = true;
            } else if v.frozen && d < THAW_R {
                let f = QueryFilter::default().groups(groups(crate::world::G_ALL, crate::world::G_GROUND | crate::world::G_BUILDING)).exclude_sensors();
                if self.ph.w.cast_ray(&Ray::new(t + Vector::new(0.0, 2.0, 0.0), -Vector::Y), 6.0, true, f).is_some() {
                    self.thaw(s);
                }
            }
        }
    }

    fn thaw(&mut self, s: usize) {
        let Some(v) = self.vehicles[s].as_mut() else { return };
        v.frozen = false;
        if let Some(b) = self.ph.w.bodies.get_mut(v.body) {
            b.set_enabled(true);
            b.wake_up(true);
        }
    }

    /// After the step's contacts: taken cars brake to a stop and stay where they stopped until the player has gone
    /// and they are out of view; taken people back on their feet go back to the street
    pub(crate) fn traffic_tend(&mut self) {
        let focus = self.ph.to_phys(self.focus[0], -self.focus[1], 0.0);
        let (eye, look) = if self.possessed >= 0 || self.player >= 0 { (self.cam.pos, self.cam.view()) } else { (self.eye, self.dir) };
        for s in 0..VEH_CAP {
            if !self.traffic.wreck[s].on {
                continue;
            }
            let Some(v) = self.vehicles[s].as_ref() else { self.traffic.wreck[s].on = false; continue };
            self.traffic.wreck[s].age += DT;
            if s as i32 == self.possessed {
                // (the one the player drives is theirs now: the one before is let go as any other)
                if !self.traffic.wreck[s].mine {
                    for w in self.traffic.wreck.iter_mut() {
                        w.mine = false;
                    }
                    self.traffic.wreck[s].mine = true;
                }
                self.traffic.wreck[s].away = 0.0;
                continue;
            }
            let t = self.ph.w.bodies[v.body].translation();
            let d = Vector::new(t.x - focus.x, 0.0, t.z - focus.z).length();
            let unseen = (t - eye).dot(look) < 0.0 || d > KEEP_R * 2.0;
            let w = &mut self.traffic.wreck[s];
            let go = if w.mine {
                w.away = if d > MINE_R { w.away + DT } else { 0.0 };
                w.away > MINE_T && unseen
            } else {
                d > KEEP_R && w.age > 3.0 && unseen
            };
            if go {
                self.vehicle_remove(s as u32);
                self.traffic.wreck[s] = Wreck::default();
            }
        }
        self.park_far(focus);
        for s in 0..CHR_CAP {
            let st = self.traffic.street[s];
            if !st.on {
                continue;
            }
            let Some(c) = self.chars[s].as_ref() else { self.traffic.street[s].on = false; continue };
            if st.leave >= 0.0 {
                self.traffic.street[s].leave += DT;
                if st.leave + DT > LEAVE_T {
                    if let Some(mut c) = self.chars[s].take() {
                        c.remove(&mut self.ph);
                    }
                    self.traffic.street[s].on = false;
                }
                continue;
            }
            // (on their feet and done raging: rage.rs)
            let up = if c.state == State::Animated && !c.gesturing() { st.up + DT } else { 0.0 };
            self.traffic.street[s].up = up;
            if c.dead {
                // (killed: lying where they fell until out of sight, then gone; the street told so, for good)
                let d = Vector::new(c.pos.x - focus.x, 0.0, c.pos.z - focus.z).length();
                let unseen = (c.pos - eye).dot(look) < 0.0;
                let lain = c.ragdoll.as_ref().map(|r| r.time).unwrap_or(0.0);
                if (unseen && (d > OWN_R || lain > DEAD_T)) || d > KEEP_R {
                    if !st.own {
                        let (x, y, z) = ((c.pos.x as f64 + self.ph.ox) as f32, (self.ph.oy - c.pos.z as f64) as f32, c.pos.y);
                        self.traffic.cmd([CMD_GIVE_PERSON, st.slot as f32, st.key as f32, x, y, z, c.heading, GIVE_DEAD]);
                    }
                    if let Some(mut c) = self.chars[s].take() {
                        c.remove(&mut self.ph);
                    }
                    self.traffic.street[s] = Street::default();
                }
                continue;
            }
            if st.own {
                // (someone of the game's own: away from the player once on their feet, gone once out of sight)
                let d = Vector::new(c.pos.x - focus.x, 0.0, c.pos.z - focus.z).length();
                let unseen = (c.pos - eye).dot(look) < 0.0;
                if (d > OWN_R && unseen) || d > KEEP_R {
                    if let Some(mut c) = self.chars[s].take() {
                        c.remove(&mut self.ph);
                    }
                    self.traffic.street[s] = Street::default();
                    continue;
                }
                if let Some(Some(c)) = self.chars.get_mut(s) {
                    let away = Vector::new(c.pos.x - st.from.x, 0.0, c.pos.z - st.from.z).normalize_or(Vector::X);
                    c.stroll = if c.state == State::Animated && up > 0.25 { away * st.pace } else { Vector::ZERO };
                }
                continue;
            }
            let far = Vector::new(c.pos.x - focus.x, 0.0, c.pos.z - focus.z).length() > KEEP_R;
            if up > BACK_T || far {
                let (x, y, z) = ((c.pos.x as f64 + self.ph.ox) as f32, (self.ph.oy - c.pos.z as f64) as f32, c.pos.y);
                let h = c.heading;
                self.traffic.cmd([CMD_GIVE_PERSON, st.slot as f32, st.key as f32, x, y, z, h, if st.dropped { GIVE_NO_LOAD } else { 0.0 }]);
                self.traffic.street[s].leave = 0.0;
            }
        }
    }
}
