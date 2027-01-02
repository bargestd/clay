// Accra Flight's game physics, in the game worker (src/workers/game.worker.ts): a Rapier world stepped at a fixed
// 120 Hz, the city around the player as collision (src/gen/collide.ts builds it in the generation workers), and the
// things that move in it. The page writes its input into `input` each frame and draws from `out`, the snapshot this
// writes after the steps of a frame (layout.rs). Calls cross the boundary a few times a frame, never per entity.
pub mod anim;
pub mod areas;
mod arrive;
pub mod board;
pub mod boat;
pub mod camera;
mod camera_set;
pub mod character;
pub mod craft_ride;
pub mod damage;
pub mod errand;
pub mod health;
pub mod gesture;
pub mod grip;
pub mod hearing;
pub mod injury;
#[allow(dead_code)]
pub mod layout;
pub mod lids;
pub mod matter;
pub mod movers;
pub mod playground;
pub mod props;
pub mod rage;
pub mod ride;
pub mod rod;
pub mod hands;
pub mod ragdoll;
pub mod shade;
pub mod shapes;
pub mod stamina;
pub mod statics;
mod tossed;
pub mod surface;
pub mod touch;
pub mod traffic;
pub mod train;
pub mod tune;
pub mod vehicle;
pub mod water;
pub mod world;
pub mod wreck;
#[cfg(test)]
mod faults;

use anim::Anim;
use camera::{Camera, Follow};
use character::{Character, Gaits, State};
use layout::*;
use props::Props;
use rapier3d::prelude::*;
use statics::Statics;
use vehicle::{astride, Drive, Vehicle, ROLE_BIKE, ROLE_MOTO, ROLE_QUAD};
use wasm_bindgen::prelude::*;
use world::{Hit, Phys};

/// a vehicle model's numbers (vehicles.json, src/game/game.ts): role, length, width, height, front and rear axle,
/// wheel radius, half the track, then the driver's hip point (x forward, y up, z right: its cabin's seat) and 1 where
/// it has one, then its cabin (vehicle.rs CABIN: all 0 where it has none)
pub const MODEL_REC: usize = 19;

#[wasm_bindgen]
pub struct Game {
    ph: Phys,
    statics: Statics,
    props: Props,
    input: Vec<f32>,
    out: Vec<f32>,
    /// where the collision world is wanted: three.js x, z (absolute), and the velocity there
    focus: [f64; 4],
    models: Vec<f32>,
    vehicles: Vec<Option<Vehicle>>,
    /// the vehicle the player drives (-1: none)
    possessed: i32,
    cam: Camera,
    /// the knocks the camera and the pad are shaken by, and what an area sets of it (camera_set.rs)
    cam_set: camera_set::CameraSet,
    anim: Option<Anim>,
    gaits: Gaits,
    chars: Vec<Option<Character>>,
    /// the player's person (-1: none yet), and the variant and skeleton it is drawn as
    player: i32,
    look: (u32, u32),
    /// the step's events for the graphs (EV_REC floats each), and buffers the contacts are copied into
    ev: Vec<f32>,
    /// the walls' and jersey units' own box debris thrown (false: the page throws the crash's real pieces instead,
    /// src/destruct/pieces.ts, through `fracture`)
    wall_debris: bool,
    touch_buf: Vec<world::Touch>,
    hit_buf: Vec<world::Hit>,
    /// furniture hit this step: collider, vehicle, type, variant, heading
    breaks: Vec<(ColliderHandle, usize, u32, u32, f32, Vector)>,
    /// the guard rail spans a bend moves (rail_hit), and by how much: a scratch list, so a blow allocates nothing
    rail_moves: [(ColliderHandle, Vector); 16],
    /// compound walls struck this step: the walls mesh collider, the vehicle, where, the way into the wall
    wall_hits: Vec<(ColliderHandle, usize, Vector, Vector)>,
    /// each guard rail span a blow moved (rail_hit): where it stood, and how far back each of its ends (-x, +x) stands now
    rail_bent: Vec<(ColliderHandle, Pose, f32, f32)>,
    /// vehicles dented this step
    dent_ev: Vec<u32>,
    /// the vehicle models' own vertices (damage.rs), as the page sent them, by model
    bases: Vec<Option<damage::Base>>,
    /// a working-out's results, read by the worker
    def_pos: Vec<f32>,
    def_nrm: Vec<f32>,
    def_moved: Vec<f32>,
    def_broken: Vec<u8>,
    def_hit: Vec<f32>,
    /// where answers come back to the graphs
    scratch: [f64; 16],
    /// the free camera's eye and view, this step
    eye: Vector,
    dir: Vector,
    /// the street's vehicles and people near the player, and what the game has taken of them (traffic.rs)
    traffic: traffic::Traffic,
    /// each street people variant's skeleton (people.json)
    skels: Vec<u8>,
    /// where the ground is soft (surface.rs), and the collision part being put in (its key and centre)
    surface: surface::Surface,
    /// what touches the ground near the camera, written down for the shore (touch.rs; off: nothing)
    touch: touch::Touching,
    /// the water at a place (water.rs)
    pub(crate) water: water::Water,
    part: (u32, f64, f64),
    /// the pose at the wheel (rage.rs set_seat_pose), and road rage's watch (rage.rs)
    seat: Option<anim::Local>,
    rage: rage::Rage,
    /// the player's energy, tiredness and sweat (stamina.rs), and the pace asked of them this step (0 a walk, 1 a jog,
    /// 2 a run: what the keys ask, no faster than the energy allows)
    stamina: stamina::Stamina,
    pace: u8,
    /// the variants an okada's rider is drawn as when thrown (set_riders), and the drivers' (a man, a woman: set_drivers;
    /// 255 none), whom a jacked car's driver is (board.rs)
    riders: Vec<u8>,
    drivers: [u8; 2],
    /// each street variant's head load in its own rest pose (set_loads: centre, half extents; none: all 0), and the
    /// number the next dropped one takes (traffic.rs drop_loads)
    loads: Vec<[f32; 6]>,
    load_id: u32,
    /// each model's driver's door (set_doors: board.rs DOOR_REC), and the player getting in or out (board.rs)
    doors: Vec<[f32; board::DOOR_REC]>,
    /// each model's lids and mirrors (set_lids), and the lid the player has a hand on (lids.rs)
    lids: lids::Lids,
    /// the vehicles' conditions: what is told of each model, this step's blows, what burns (health.rs)
    life: health::Life,
    /// each model's bicycle numbers (set_bikes: ride.rs BIKE_REC; all 0 for one that is not a bike), and the player on one
    bikes: Vec<[f32; ride::BIKE_REC]>,
    pub(crate) ride: ride::Ride,
    /// walking to a bike to get on it: its slot and for how long (s; ride.rs)
    mounting: Option<(usize, f32)>,
    /// the craft (craft_ride.rs): the first of their models, the page's placed ones near the player, whose each slot's is, the player with one, the
    /// one pushed by hand and where, and which way the keys send whoever walks her deck
    craft0: u32,
    crafts: Vec<craft_ride::Placed>,
    whose: [craft_ride::Whose; VEH_CAP],
    pub(crate) sailor: Option<craft_ride::Sailor>,
    /// how closed the player's hands are (grip.rs)
    pub(crate) grips: grip::Grips,
    pub(crate) rod: rod::Rod,
    /// taken to do something at a place, and sitting on an edge there (errand.rs)
    pub(crate) errand: Option<errand::Errand>,
    pub(crate) perch: Option<errand::Perch>,
    pub(crate) sit_clip: i32,
    /// the phone, the fists, the bat and the guns (hands.rs)
    pub(crate) hands: hands::Hands,
    pushing: Option<craft_ride::Push>,
    /// knocked off what they rode, not yet past it (tossed.rs)
    tossed: Option<tossed::Tossed>,
    /// boxes the page moves: a lift's cabin, its doors (movers.rs)
    movers: movers::Movers,
    /// the railway stations' ticket gates, shut (the same boxes, told by another part of the page)
    gates: movers::Movers,
    /// the trains near, and whether the player is on one (train.rs)
    trains: train::Trains,
    rides: bool,
    /// how far they are bent to her, and where her edge is (physics) and the way they push
    bent: (f32, Vector, Vector),
    deck_want: Vector,
    craft_eye: f32,
    craft_nth: u32,
    board: Option<board::Board>,
    /// getting off a bike (or out of what has no door to walk through) that was moving: braked to a stop first, for
    /// how long so far (s): exit_vehicle
    leaving: Option<f32>,
    /// the vehicle the player was on or in last (its slot, -1 none): F finds it from further away (nearest_vehicle)
    last_ridden: i32,
}

/// events for the graphs: a vehicle hit something (vehicle, force N, what: 0 the world, 1 a vehicle, 2 a person, 3
/// something loose, then x, y, z in city coordinates, and how much its velocity along the ground changed in the step,
/// m/s); a person went down (person, the vehicle that hit them or -1); a person got up (person, the vehicle that
/// knocked them down or -1); the player got into a vehicle (vehicle); out of one (vehicle). Road rage's are rage.rs's
/// (9, 10).
pub const EV_HIT: f32 = 1.0;
/// a vehicle's speed along the ground changed by more than this in a step (m/s): a crash, whose turn and lift are settled
/// (Game::settle); a car leaning on a wall or another is not
const SETTLE_DV: f32 = 0.5;
pub const EV_DOWN: f32 = 2.0;
pub const EV_UP: f32 = 3.0;
pub const EV_ENTER: f32 = 4.0;

/// the way to the right of a view, along the ground
fn flat_right(view: Vector) -> Vector { Vector::new(-view.z, 0.0, view.x).normalize_or(Vector::ZERO) }

/// lowbias32 (C. Wellons), as src/core/hash.ts has it: the page and the game pick the same from the same bits
pub(crate) fn hash32(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7feb_352d);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846c_a68b);
    x ^= x >> 16;
    x
}
pub const EV_LEAVE: f32 = 5.0;
/// getting off something moving with no door to walk through (a bike): braked until slower than this (m/s), or for at
/// most this long (s), then off
const LEAVE_V: f32 = 0.6;
/// F finds the vehicle the player was on last from this far from its end (m), where nothing nearer is
const LAST_R: f32 = 6.0;
const LEAVE_MAX: f32 = 4.0;
/// a piece of street furniture knocked loose (type, variant, x, y of its base, z, the vehicle's speed, the vehicle)
pub const EV_BREAK: f32 = 6.0;
/// a vehicle has new dents (vehicle, model): the worker has its model dented again (deform)
pub const EV_DENT: f32 = 7.0;
/// a tree struck by a vehicle: its place (city x, y, z), the push's way (x, z), how hard (0 .. 1)
pub const EV_SHAKE: f32 = 8.0;
/// What only the game knows as a breakable, from 200 on, past every number of the street furniture's own (src/render/props.ts
/// PROP, 0 to 199; they were 40 to 47 until 27 Dec 2026, and the aerials, bins, skips, heaps and lamp signs had come to have
/// the same ones: faults.rs). A tag holds 0 to 255.
///
/// a tree's type among the tagged colliders (src/gen/collide.ts TREE)
pub const TREE: u32 = 200;
/// a utility pole leant over by a blow (pole_hit): where its foot is (city x, y, z), the way its top went (x, z, unit),
/// how far it leans now (radians), the vehicle
pub const EV_LEAN: f32 = 14.0;
/// a utility pole's blow, half the vehicle's mass times its speed squared along the ground (J): from the first it leans
/// over, from the second it comes down; timber, then concrete. The test's sedan (examples/poleknock.rs) leaves timber
/// standing at 15 km/h, leans it from 20 (3.5 degrees) to 40 (16), brings it down at 45; concrete stands at 20, leans
/// from 25 (3) to 55 (18), comes down at 60. A vehicle twice the mass does as much at 0.7 of the speed. (A street light
/// comes down at 18 km/h whatever strikes it; before 7 Nov 2026 a utility pole came down at 40 and stood below.)
const POLE_WOOD: (f32, f32) = (18_000.0, 100_000.0);
const POLE_CONCRETE: (f32, f32) = (30_000.0, 170_000.0);
/// a blow that leans a pole leans it this far (degrees) at the least, this far just short of bringing it down; a pole
/// leant past POLE_DOWN_DEG by the blows together comes down
const POLE_LEAN_DEG: f32 = 3.0;
const POLE_LEAN_MAX: f32 = 20.0;
const POLE_DOWN_DEG: f32 = 30.0;
/// a sign drawn by the signs' renderer from a list of its own (src/render/signs/signs.ts: a junction's direction board,
/// overhead board or speed limit, or one placed in the editor), made by the game worker: its shape (signs.ts SIGN) in
/// the variant's low three bits, its printed design + 1 above them
pub const ROADSIGN: u32 = 201;
/// the walls' median barriers and guard rails, each unit or span its own collider (src/gen/collide.ts barrierPrims;
/// Kobina, 15 Nov 2026: "add impact physics to both guard rails and jersey barriers"): a jersey unit (its variant 1:
/// with its mesh fence), a guard rail's span post to post (its variant: which faces have beams)
pub const JERSEY: u32 = 202;
pub const RAIL: u32 = 203;
/// a guard rail bent by a blow (rail_hit): where it was struck (city x, y, z), the way it was pushed (x, z, unit), how
/// far it went (m), over how far along it the bend eases out (m)
pub const EV_BEND: f32 = 15.0;
/// a blow across a guard rail (half the vehicle's mass times its speed across the rail squared, J): from the first it
/// bends; it bends a metre for the second, to RAIL_MAX. A W-beam on posts gives about 0.6 to 1 m to a car at 100 km/h
/// and 25 degrees (EN 1317 N2 / MASH TL-3 working widths): 1,300 kg at 27.8 m/s, 11.7 across, is 90 kJ
const RAIL_BEND: (f32, f32) = (6_000.0, 100_000.0);
const RAIL_MAX: f32 = 0.9;
/// a blow across a jersey unit (half the vehicle's mass times its speed across the unit squared, J; Kobina, 15 Nov 2026:
/// "when you hit a jersey barrier is should not get missing but rather crack most of the time, or have parts broken off,
/// sometime, depending on impact"): from the first it cracks; past the second a piece of its top may break off, the more
/// likely the harder (to JERSEY_CHIP_MAX); from the third a large part of its top most often does. The unit stays where
/// it stands: 2 t of concrete on the road, a car does not take it away. A 1,300 kg car: cracks at 13 km/h straight on
/// (or 40 at 20 degrees); chips sometimes from about 20 km/h straight on (60 at 20); breaks at 55 straight on.
const JERSEY_DAMAGE: (f32, f32, f32) = (8_000.0, 20_000.0, 150_000.0);
const JERSEY_CHIP_MAX: f32 = 0.85;
/// a part's damage (EV_DAMAGE): where (city x, y of the blow, z), the way it was pushed (x, z, unit), the damage's level
/// (1 cracked, 2 pieces broken off or a hole knocked in, 3 a large part broken off or the wall broken through) plus ten
/// times what it was (0 a compound wall, its material in the second byte: + 100 x WALL_MAT; 1 a jersey unit), the blow's
/// energy (kJ)
pub const EV_DAMAGE: f32 = 16.0;
/// the pieces a blow breaks off a wall or a barrier, loose (props.rs KIND: 10 + this type; their variant what they are:
/// 0 concrete from a jersey unit, 1 sandcrete block, 2 a precast panel's piece, 3 a sheet, 4 a railing's bar)
pub const DEBRIS: u32 = 204;
/// an advert stand placed in the editor that a car can knock down (src/render/ads/stands.ts solid, made into the
/// collision by the game worker): its kind (wasm/accra-ads) in the variant's low four bits, 5 a median lightbox, 6 a
/// chalk A-frame. Knocked loose, it and the medium billboard (13) carry where they stood (east, north) in their loose
/// record's size and more, so the stands' renderer draws the very stand that stood there
pub const AD_STAND: u32 = 205;
/// a selling point (wasm/accra-trade STAND: umbrella stands, tables, booths, kiosks), its recipe in the variant: knocked
/// over by the speed its size asks, and loose it carries where it stood as an AD_STAND does (src/game/shared.ts STAND)
pub const STAND: u32 = 207;
/// a compound wall's strength by its material (src/gen/walls.ts WALL_MAT), J across it at the blow: it cracks, it has a
/// hole knocked in (the car stopped), it is broken through (the car goes on, slowed by breaking it and by the weight it
/// shoves, `mass` kg); and the pieces it throws (DEBRIS variant, their half sizes, mass each). A 1,300 kg car: a 150 mm
/// sandcrete block wall, rendered or not, cracks at 11 km/h, has a hole knocked in from 21 and is broken through from 30;
/// a precast panel wall cracks at 16, holes at 32, breaks at 43; a sheet or a hoarding goes down at 17; a railing's bars
/// give at 25. Old walls are weaker (0.7). Each blow +-25 % (blocks are not all bedded alike).
struct Strength { crack: f32, hole: f32, breach: f32, mass: f32, debris: u32, half: [f32; 3], kg: f32 }
fn strength(mat: u8) -> Option<Strength> {
    const MASONRY: Strength = Strength { crack: 6_000.0, hole: 22_000.0, breach: 45_000.0, mass: 300.0, debris: 1, half: [0.225, 0.11, 0.075], kg: 14.0 };
    match mat {
        1 | 2 | 7 => Some(MASONRY),
        8 => Some(Strength { crack: 4_200.0, hole: 15_000.0, breach: 32_000.0, ..MASONRY }),
        0 => Some(Strength { crack: 12_000.0, hole: 50_000.0, breach: 90_000.0, mass: 400.0, debris: 2, half: [0.5, 0.3, 0.05], kg: 60.0 }),
        3 | 4 => Some(Strength { crack: 3_000.0, hole: 14_000.0, breach: 14_000.0, mass: 40.0, debris: 3, half: [0.75, 0.45, 0.01], kg: 8.0 }),
        5 => Some(Strength { crack: 5_000.0, hole: 18_000.0, breach: 35_000.0, mass: 150.0, debris: 0, half: [0.1, 0.35, 0.1], kg: 20.0 }),
        6 => Some(Strength { crack: 4_000.0, hole: 30_000.0, breach: 30_000.0, mass: 80.0, debris: 4, half: [0.6, 0.02, 0.02], kg: 6.0 }),
        _ => None,
    }
}
const EV_MAX: usize = 64;

pub(crate) fn push_ev(ev: &mut Vec<f32>, r: [f32; EV_REC]) {
    if ev.len() < EV_MAX * EV_REC {
        ev.extend_from_slice(&r);
    }
}

#[wasm_bindgen]
impl Game {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Game {
        let mut vehicles = Vec::with_capacity(VEH_CAP);
        vehicles.resize_with(VEH_CAP, || None);
        let mut chars = Vec::with_capacity(CHR_CAP);
        chars.resize_with(CHR_CAP, || None);
        Game {
            ph: Phys::new(),
            statics: Statics::new(),
            props: Props::new(),
            input: vec![0.0; IN_LEN],
            out: vec![0.0; SNAP_LEN],
            focus: [0.0; 4],
            models: Vec::new(),
            vehicles,
            possessed: -1,
            cam: Camera::new(),
            cam_set: Default::default(),
            anim: None,
            gaits: Gaits::default(),
            chars,
            player: -1,
            look: (0, 0),
            ev: Vec::with_capacity(EV_MAX * EV_REC),
            wall_debris: true,
            touch_buf: Vec::with_capacity(64),
            hit_buf: Vec::with_capacity(64),
            breaks: Vec::with_capacity(16),
            rail_moves: [(ColliderHandle::invalid(), Vector::ZERO); 16],
            wall_hits: Vec::with_capacity(8),
            rail_bent: Vec::new(),
            dent_ev: Vec::with_capacity(8),
            bases: Vec::new(),
            def_pos: Vec::new(),
            def_nrm: Vec::new(),
            def_moved: Vec::new(),
            def_broken: Vec::new(),
            def_hit: Vec::new(),
            scratch: [0.0; 16],
            eye: Vector::ZERO,
            dir: Vector::X,
            traffic: traffic::Traffic::new(),
            skels: Vec::new(),
            surface: surface::Surface::default(),
            touch: touch::Touching::new(),
            water: water::Water::default(),
            part: (0, 0.0, 0.0),
            seat: None,
            rage: rage::Rage::default(),
            stamina: stamina::Stamina::default(),
            pace: 1,
            riders: Vec::new(),
            drivers: [255; 2],
            loads: Vec::new(),
            load_id: 0,
            doors: Vec::new(),
            lids: Default::default(),
            life: Default::default(),
            bikes: Vec::new(),
            ride: ride::Ride::default(),
            mounting: None,
            leaving: None,
            last_ridden: -1,
            board: None,
            craft0: u32::MAX,
            crafts: Vec::with_capacity(32),
            whose: Default::default(),
            sailor: None,
            grips: grip::Grips::default(),
            rod: rod::Rod::default(),
            errand: None,
            perch: None,
            sit_clip: -1,
            hands: hands::Hands::default(),
            pushing: None,
            tossed: None,
            movers: movers::Movers::default(),
            gates: movers::Movers::default(),
            trains: train::Trains::new(),
            rides: false,
            bent: (0.0, Vector::ZERO, Vector::X),
            deck_want: Vector::ZERO,
            craft_eye: 0.0,
            craft_nth: 3,
        }
    }

    pub fn input_ptr(&self) -> *const f32 {
        self.input.as_ptr()
    }
    pub fn out_ptr(&self) -> *const f32 {
        self.out.as_ptr()
    }
    pub fn out_len(&self) -> usize {
        self.out.len()
    }

    /// the vehicle models' numbers, MODEL_REC each, in vehicles.json's order
    pub fn set_models(&mut self, t: &[f32]) {
        self.models = t.to_vec();
        // (the craft's after them)
        self.craft_models();
    }

    /// The people's clips: clips.bin (the street's, with every body's joints), clips.game.bin (the player's own) and
    /// clips.kit.bin (the moves kit's), whole, in this order; an empty one where the page has none (anim.rs)
    pub fn set_anim(&mut self, street: &[u8], own: &[u8], kit: &[u8]) {
        self.anim = Some(Anim::new(&[street, own, kit]));
    }

    /// which clips stand and move: idle, then walk, jog, run, fast run
    pub fn set_gaits(&mut self, idle: u32, walk: u32, jog: u32, run: u32, fast: u32) {
        self.gaits = Gaits { idle: idle as usize, moving: [walk as usize, jog as usize, run as usize, fast as usize], moves: self.gaits.moves };
    }

    /// the people variants an okada's rider may be (men: people.json's order as street life loaded it)
    pub fn set_riders(&mut self, v: &[u8]) {
        self.riders = v.to_vec();
    }

    /// the people variants the cars' drivers are drawn as, a man and a woman (src/npc/driver.ts DRIVERS: people.json's
    /// order as street life loaded it; 255 none): a jacked car's driver gets out as one of them (board.rs)
    pub fn set_drivers(&mut self, v: &[u8]) {
        for (k, x) in v.iter().take(2).enumerate() {
            self.drivers[k] = *x;
        }
    }

    /// Each vehicle model's bonnet, boot and outside mirrors, lids.rs LID_REC floats a model in set_models' order
    /// (src/workers/game.worker.ts lidTable)
    pub fn set_lids(&mut self, v: &[f32]) { self.lids_set(v); }

    /// Each vehicle model's driver's door, board.rs DOOR_REC floats a model in set_models' order (src/workers/game.worker.ts
    /// doorTable, from vehicles.json `panels` and `steps`): its hinge's pivot (x, z), full angle, window belt, 1 where it
    /// has one; then the steps up to it where its sill is high (a truck's): the sill, the door's back edge, where along
    /// they are (x from, to), how far out their outer edge is (|z|), how many (up to 4) and their tops.
    pub fn set_doors(&mut self, v: &[f32]) {
        self.doors = v.chunks_exact(board::DOOR_REC).map(|c| c.try_into().unwrap()).collect();
    }

    /// Each vehicle model's bicycle numbers, ride.rs BIKE_REC floats a model in set_models' order (src/workers/game.worker.ts
    /// bikeTable, from vehicles.json `bike`; all 0 for a model that is not one)
    pub fn set_bikes(&mut self, v: &[f32]) {
        self.bikes = v.chunks_exact(ride::BIKE_REC).map(|c| c.try_into().unwrap()).collect();
    }

    /// Each street variant's head load, six floats a variant (src/game/draw.ts loadBoxes, from its model): the load's
    /// centre and half extents in the variant's rest pose (m); all 0 for a variant that carries none.
    pub fn set_loads(&mut self, v: &[f32]) {
        self.loads = v.chunks_exact(6).map(|c| [c[0], c[1], c[2], c[3], c[4], c[5]]).collect();
    }

    /// The clips of the body's own moves (character.rs Moves), by their index in the game's clips (-1: none): the
    /// stagger back, up from the back, up from the front, the jump standing, running, in the air, a hard landing,
    /// crawling, scrambling on all fours, into a car's driver's seat, out of it; `air`: where in each jump the feet
    /// leave the ground and land (parts of it: the standing jump's two, the running one's two), then the car clips'
    /// six marks each (board.rs; -1: none)
    pub fn set_moves(&mut self, r: &[i32], air: &[f32]) {
        let Some(a) = self.anim.as_ref() else { return };
        let get = |i: usize| r.get(i).copied().filter(|&c| c >= 0 && (c as usize) < a.clips.len()).map(|c| c as usize);
        let leap = |c: Option<usize>, k: usize| c.map(|c| (c, air.get(k).copied().unwrap_or(0.25), air.get(k + 1).copied().unwrap_or(0.6)));
        let marked = |c: Option<usize>, k: usize| {
            let m = air.get(k..k + 6).filter(|m| m.iter().all(|&x| (0.0..=1.0).contains(&x)))?;
            c.map(|c| (c, [m[0], m[1], m[2], m[3], m[4], m[5]]))
        };
        self.gaits.moves = character::Moves {
            shoved: get(0),
            up_back: get(1),
            up_front: get(2),
            jump: leap(get(3), 0),
            run_jump: leap(get(4), 2),
            falling: get(5),
            landing: get(6),
            crawl: get(7),
            scramble: get(8),
            car_in: marked(get(9), 4),
            car_out: marked(get(10), 10),
            ladder: get(11),
            water: self.gaits.moves.water,
        };
    }

    /// The moves kit (character/traverse.rs): its clips' records (ACT_REC floats each, in its order) and their root
    /// tracks, the game's clips holding theirs already (set_anim). Only the page that asks for it has it.
    pub fn set_kit(&mut self, recs: &[f32], roots: &[f32]) {
        if let Some(a) = self.anim.as_mut() {
            a.kit = Some(character::traverse::Kit::new(recs, roots, a.clips.len()));
        }
    }

    /// A skeleton's rest joints given outright (18 x 3, the rig's order; anim.rs set_heads): the main character's own,
    /// as the next skeleton after the pack's. After set_anim, before set_player_look names it
    pub fn set_skeleton(&mut self, s: u32, heads: &[f32]) {
        self.touch.his = Some(s as usize);
        if let Some(a) = self.anim.as_mut() {
            a.set_heads(s as usize, heads);
        }
    }

    /// the people variant the player is drawn as, and its skeleton (people.json)
    pub fn set_player_look(&mut self, variant: u32, skel: u32) {
        self.look = (variant, skel);
        // (the person the player already is takes it too: the look can arrive after the first spawn)
        if let Some(Some(c)) = self.chars.get_mut(self.player.max(0) as usize).filter(|_| self.player >= 0) {
            c.variant = variant;
            c.skel = skel as usize;
            c.reset_stance();
        }
    }

    /// A person of `variant` (skeleton `skel`) on its feet at a city point (three.js x, y, z), facing `heading`
    /// (clockwise from north, rad). Returns its slot, or -1.
    pub fn char_spawn(&mut self, variant: u32, skel: u32, x: f64, y: f64, z: f64, heading: f32) -> i32 {
        let Some(slot) = self.chars.iter().position(|c| c.is_none()) else { return -1 };
        let at = self.ph.to_phys(x, -z, y);
        // the people records' heading turns the model's +Z (forward) about up: north is -Z, so heading h is pi - h
        self.chars[slot] = Some(Character::new(&mut self.ph, skel as usize, variant, at, std::f32::consts::PI - heading));
        slot as i32
    }

    pub fn player(&self) -> i32 {
        self.player
    }

    /// A vehicle of model `m` with its ground point at a city point (three.js x, y, z), heading clockwise from north
    /// (rad). Returns its slot, or -1 when the model is unknown or every slot is taken.
    pub fn vehicle_spawn(&mut self, m: u32, x: f64, y: f64, z: f64, heading: f32) -> i32 {
        let o = m as usize * MODEL_REC;
        if o + MODEL_REC > self.models.len() {
            return -1;
        }
        if let Some(kind) = self.craft_kind(m) {
            // (on the water over that ground, where there is any)
            return self.craft_call(kind, x, y, z, heading);
        }
        let Some(slot) = self.vehicles.iter().position(|v| v.is_none()) else { return -1 };
        let t = &self.models[o..o + MODEL_REC];
        let at = self.ph.to_phys(x, -z, y);
        let mut v = Vehicle::new(&mut self.ph, m, t[0] as u32, t[1], t[2], t[3], t[4], t[5], t[6], t[7], at,
            std::f32::consts::FRAC_PI_2 - heading, Some(&t[12..19]));
        // (a bicycle's gearing: its cranks turn with the rear wheel by it)
        if let Some(b) = self.bike_of(m) {
            v.ratio = b[17];
        }
        // (a street car standing there goes: traffic.rs)
        self.traffic_clear(at, t[1] * 0.5 + 3.0);
        // (the game's own has no paint number of the street's: one of its own from where it stands, for its age and its dirt)
        let own = hash32((x as f32).to_bits() ^ (z as f32).to_bits().rotate_left(11) ^ m.wrapping_mul(0x9e37_79b9));
        v.health = self.health_new(m as usize, v.role, (own >> 8) as f32, false, own);
        self.life.forget(slot);
        self.vehicles[slot] = Some(v);
        slot as i32
    }

    /// someone at the wheel of `slot` (its engine running), or nobody: the player taking it gets them out first (board.rs
    /// jacks); a car taken from the traffic has its driver already (traffic.rs adopt_car)
    pub fn vehicle_set_driver(&mut self, slot: u32, on: bool) {
        if let Some(Some(v)) = self.vehicles.get_mut(slot as usize) {
            v.driver = on && !astride(v.role);
            v.running = on && v.role != ROLE_BIKE && v.boat.is_none();
        }
    }

    pub fn vehicle_remove(&mut self, slot: u32) {
        // (a placed craft is the page's again: craft_ride.rs)
        self.craft_lost(slot as usize);
        if let Some(v) = self.vehicles.get_mut(slot as usize).and_then(|v| v.take()) {
            self.ph.w.remove_body(v.body);
        }
        if self.possessed == slot as i32 {
            self.possessed = -1;
        }
        if self.last_ridden == slot as i32 {
            self.last_ridden = -1;
        }
    }

    /// the player takes the wheel of `slot` (-1: gets out of whatever it drives)
    pub fn possess(&mut self, slot: i32) {
        self.possessed = if slot >= 0 && self.vehicles.get(slot as usize).is_some_and(|v| v.is_some()) { slot } else { -1 };
    }

    pub fn possessed(&self) -> i32 {
        self.possessed
    }

    pub fn vehicle_reset(&mut self, slot: u32) {
        if let Some(Some(v)) = self.vehicles.get_mut(slot as usize) {
            v.reset(&mut self.ph);
        }
    }

    /// One fixed step. `first`: the first step of this frame, which takes the frame's presses and look.
    pub fn step(&mut self, first: bool) {
        // (the sea as it is at this step's own time, for all who are in it: water.rs)
        self.water.step(&self.ph);
        let i = &self.input;
        let pressed = if first { i[IN_PRESSED] as u32 } else { 0 };
        let (look_x, look_y, zoom) = if first { (i[IN_LOOK_X], i[IN_LOOK_Y], i[IN_ZOOM]) } else { (0.0, 0.0, 0.0) };
        let eye = self.ph.to_phys(i[IN_CAM_X] as f64, -(i[IN_CAM_Z] as f64), i[IN_CAM_Y] as f64);
        let dir = Vector::new(i[IN_CAM_DX], i[IN_CAM_DY], i[IN_CAM_DZ]);
        let drive = Drive { throttle: i[IN_THROTTLE], brake: i[IN_BRAKE], steer: i[IN_STEER], handbrake: i[IN_HANDBRAKE] };
        // (getting off something moving: the brakes on, held upright and steered straight, until it stops: exit_vehicle)
        if self.leaving.is_some() && self.possessed < 0 {
            self.leaving = None;
        }
        let drive = if self.leaving.is_some() { Drive { brake: 1.0, ..Drive::default() } } else { drive };
        // (fishing from a canoe the hands are on the rod, not on the paddle: rod.rs)
        let drive = if self.rod_idles() && self.sailor.and_then(|s| self.vehicles.get(s.slot)?.as_ref()?.boat.as_ref()).is_some_and(|b| b.k.drive.is_none()) { Drive::default() } else { drive };
        let (cam_x, cam_z) = (i[IN_CAM_X] as f64, i[IN_CAM_Z] as f64);
        let (move_x, move_y, i_held) = (i[IN_MOVE_X], i[IN_MOVE_Y], i[IN_HELD] as u32);
        self.eye = eye;
        self.dir = dir;
        if pressed & B_DROP != 0 {
            // a box and a ball six metres over whatever the camera looks at
            if let Some((_, t)) = self.ph.w.cast_ray(&Ray::new(eye, dir), 3000.0, true, QueryFilter::default()) {
                let p = eye + dir * t + Vector::new(0.0, 6.0, 0.0);
                self.props.drop(&mut self.ph, 0, p - Vector::new(0.6, 0.0, 0.0));
                self.props.drop(&mut self.ph, 1, p + Vector::new(0.6, 1.5, 0.0));
            }
        }
        // (getting in and out, spawning, resetting, the horn and the dev keys are the graphs' now: src/game/graphs)
        // the focus and what the camera follows: the player's vehicle, else the player, else the free camera
        let mut follow: Option<Follow> = None;
        let view = self.cam.view();
        let on_foot = self.possessed < 0 && self.player >= 0;
        // (at the wheel or getting in or out, the person is where they are drawn: their place had stayed where they got in,
        // so getting out the camera flew back there, and the focus with it, which took the collision round the car away
        // and the street with it (Kobina, 5 Nov 2026: "the camera goes to where I entered the vehicle, even if I've driven
        // to a far place", "the hero sometimes falls from the sky"))
        if let Some(Some(c)) = self.chars.get_mut(self.player.max(0) as usize).filter(|_| self.player >= 0) {
            if c.state == State::Seated && c.shown {
                c.pos = c.root;
            }
        }
        // (getting out, the camera and the focus stay with the vehicle until they are on their feet beside it)
        let cam_car = if self.possessed >= 0 { self.possessed } else { self.board.as_ref().filter(|b| !b.inward).map(|b| b.slot as i32).unwrap_or(-1) };
        if cam_car >= 0 && self.vehicles.get(cam_car as usize).is_some_and(|v| v.is_some()) {
            if let Some(Some(v)) = self.vehicles.get(cam_car as usize) {
                let b = &self.ph.w.bodies[v.body];
                let t = b.translation();
                let vel = b.linvel();
                let f = b.rotation() * Vector::X;
                let h = Vector::new(f.x, 0.0, f.z).normalize_or(Vector::X);
                let m = &self.models[v.model as usize * MODEL_REC..];
                follow = Some(Follow { at: t, heading: h, speed: v.speed, size: m[1], height: m[3] * 0.75 + 0.6, body: Some(v.body), swing: 1.0 });
                // (a craft: by whoever steers her, over the slow of the waves: craft_ride.rs)
                if let (Some((at, size, height, speed)), Some(f)) = (self.craft_follow(cam_car, self.craft_eye), follow.as_mut()) {
                    (f.at, f.size, f.height, f.speed) = (at, size, height, speed);
                }
                self.focus = [t.x as f64 + self.ph.ox, t.z as f64 - self.ph.oy, vel.x as f64, vel.z as f64];
            }
        } else if let Some(Some(c)) = self.chars.get(self.player.max(0) as usize).filter(|_| self.player >= 0 && self.possessed < 0) {
            let at = c.ragdoll.as_ref().map(|r| self.ph.w.bodies[r.bodies[0]].translation() - Vector::new(0.0, 0.9, 0.0)).unwrap_or(c.pos);
            let h = Vector::new(c.heading.sin(), 0.0, c.heading.cos());
            // (aiming, the eye comes in over the right shoulder: hands.rs)
            let near = self.hands.close_eye();
            let side = flat_right(view) * (0.42 * near);
            follow = Some(Follow { at: at + side, heading: h, speed: c.vel.length(), size: 1.2 - 1.75 * near, height: 1.55, body: Some(c.body), swing: 0.25 });
            self.focus = [at.x as f64 + self.ph.ox, at.z as f64 - self.ph.oy, c.vel.x as f64, c.vel.z as f64];
        } else {
            self.focus = [cam_x, cam_z, 0.0, 0.0];
        }
        // (who weighs on which craft, and a push by hand: craft_ride.rs)
        self.craft_before(self.deck_want);
        for (k, v) in self.vehicles.iter_mut().enumerate() {
            let Some(v) = v else { continue };
            // (held still far away: traffic.rs park_far)
            if v.frozen {
                continue;
            }
            // (nobody at the wheel: the brakes and the handbrake on, which hold it without putting it into reverse)
            v.driverless = k as i32 != self.possessed;
            v.ridden = v.rider || k as i32 == self.possessed;
            v.sprint = k as i32 == self.possessed && i_held & B_SPRINT != 0;
            // (a paddle is not in hands that hold the rod: rod.rs)
            v.drive = if k as i32 == self.possessed { if self.rod.w > 0.0 && v.boat.as_ref().is_some_and(|b| b.k.drive.is_none()) { Drive::default() } else { drive } }
                else if v.auto.is_some() { v.autopilot(&self.ph) }
                else if v.free { Drive::default() }
                else { Drive { brake: 1.0, handbrake: 1.0, ..Drive::default() } };
            v.drive = self.water.cars.drive(k, v.speed, v.drive);
            // (a quad on sand handles as one: is it off the carriageways?)
            if v.role == ROLE_QUAD {
                let t = self.ph.w.bodies[v.body].translation();
                v.soft = self.surface.soft(t.x as f64 + self.ph.ox, self.ph.oy - t.z as f64);
            }
            if v.boat.is_some() {
                v.sail(&mut self.ph, &self.water);
            } else {
                v.step(&mut self.ph);
            }
        }
        // (in the water: water/cars.rs)
        self.cars_wet();
        if let Some(t) = self.leaving {
            let speed = self.veh(self.possessed).map(|v| v.speed.abs()).unwrap_or(0.0);
            self.leaving = Some(t + world::DT);
            if speed < LEAVE_V || t > LEAVE_MAX {
                self.leaving = None;
                self.exit_vehicle(true);
            }
        }
        // (walking to a vehicle's door to get in: board.rs; a direction held gives it up)
        let board_want = self.board_want(move_x.abs() + move_y.abs() > 0.1);
        let board_want = board_want.or_else(|| self.bike_want(move_x.abs() + move_y.abs() > 0.1));
        let board_want = board_want.or_else(|| self.craft_want(move_x.abs() + move_y.abs() > 0.1));
        let board_want = board_want.or_else(|| self.lids_want(move_x.abs() + move_y.abs() > 0.1));
        self.people_wet(self.cam.aim(), move_x, move_y, i_held, pressed);
        let board_want = board_want.or_else(|| self.swim_want(move_x.abs() + move_y.abs() > 0.1));
        // (taken to a place to do something there: errand.rs)
        let board_want = board_want.or_else(|| self.errand_want(move_x.abs() + move_y.abs() > 0.1));
        let mut walks = Vector::ZERO;
        if let Some(a) = self.anim.as_ref() {
            // the player walks the way the camera looks: forward is the view along the ground
            let fwd = Vector::new(view.x, 0.0, view.z).normalize_or(Vector::X);
            let right = fwd.cross(Vector::Y);
            let held = i_held;
            // the pace: a jog with a direction held, a walk with Ctrl or Cmd held too, a run with Shift (Kobina, 18 Nov
            // 2026), and no faster than the energy left allows (stamina.rs: tired, a run is a jog and a jog a walk)
            let asks = if held & B_WALK != 0 || self.hands.strolls(self.input[IN_HANDS] as u32, held & B_SPRINT != 0) { 0 } else if held & B_SPRINT != 0 { 2 } else { 1 };
            self.pace = asks.min(self.stamina.level);
            let pace = tune::get([tune::T::Walk, tune::T::Jog, tune::T::Sprint][self.pace as usize]);
            let mv = Vector::new(move_x, 0.0, move_y);
            let want = (fwd * mv.z + right * mv.x).clamp_length_max(1.0) * pace;
            // (Space jumps, Ctrl goes down on all fours or back up: the player's own, on foot)
            if on_foot {
                if let Some(Some(c)) = self.chars.get_mut(self.player as usize) {
                    // (with the moves kit, the playground's: Space goes over, onto, up or off what is there, Z crouches
                    // (Shift and Z on all fours), X dives)
                    let kit = a.kit.is_some();
                    // (with the guard up it is a dodge: hands.rs)
                    if pressed & B_JUMP != 0 && !self.hands.guards(self.input[IN_HANDS] as u32) && !c.leap_in(&self.ph, &self.water, a, want) {
                        if kit { c.spring(&self.ph, a, want); } else { c.jump(&self.gaits); }
                    }
                    if kit && pressed & B_SHOVE != 0 {
                        c.dive(&self.ph, a, want);
                    }
                    if pressed & B_CROUCH != 0 && c.state == State::Animated && !c.swim.on() {
                        if kit && held & B_SPRINT == 0 { c.duck(&self.ph); } else { c.crawl = !c.crawl; }
                    }
                }
            }
            // (someone swimming walks nowhere: up against a craft they take hold of her side, they do not push her off)
            let swims = self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).is_some_and(|c| c.swim.on());
            walks = want;
            self.deck_want = if on_foot && !swims { want } else { Vector::ZERO };
            let want = board_want.unwrap_or(want);
            self.movers.step(&mut self.ph, &mut self.chars);
            // (the player's breathing, into their chest: character.rs breathe)
            let breath = (self.stamina.pant * tune::get(tune::T::StamPant), self.stamina.breath, self.stamina.tired);
            for (k, c) in self.chars.iter_mut().enumerate() {
                let Some(c) = c else { continue };
                c.breath = if k as i32 == self.player { breath } else { (0.0, 0.0, 0.0) };
                c.step(&mut self.ph, a, &self.gaits, if k as i32 == self.player && on_foot { want } else if k as i32 == self.player { Vector::ZERO } else { c.stroll });
            }
        }
        self.people_board();
        let wet = self.player_effort();
        // the player's energy and sweat, by what their body did this step: on their feet by how fast they went along the
        // ground and how steeply up; at the wheel, down or getting up, at rest
        if let Some(Some(c)) = self.chars.get(self.player.max(0) as usize).filter(|_| self.player >= 0) {
            let doing = if let Some(d) = wet { d } else if c.state == State::Animated && self.possessed < 0 {
                stamina::Doing::Feet { speed: Vector::new(c.vel.x, 0.0, c.vel.z).length(), grade: c.climb().tan() }
            } else {
                stamina::Doing::Rest
            };
            self.stamina.step(doing);
        }
        self.people_marks();
        self.touches();
        self.traffic_place();
        self.trains_step();
        // the origin under the focus once it has gone a kilometre from it: here, after every cast this step makes
        // before the physics' own (world.rs recentre), with what is kept in physics coordinates moved with the bodies
        if let Some(d) = self.ph.recentre(self.focus[0], -self.focus[1]) {
            for c in self.chars.iter_mut().flatten() {
                c.shift(d);
            }
            if let Some(k) = self.anim.as_mut().and_then(|a| a.kit.as_mut()) {
                for l in k.ladders.iter_mut() {
                    l.at += d;
                }
            }
            for v in self.vehicles.iter_mut().flatten() {
                for w in v.wheels.iter_mut() {
                    w.point += d;
                }
            }
            self.cam.shift(d);
            self.rod.shift(d);
            if let Some(p) = self.perch.as_mut() { p.shift(d); }
            (self.hands.at, self.hands.place) = (self.hands.at + d, self.hands.place + d);
            self.eye += d;
            if let Some(f) = follow.as_mut() {
                f.at += d;
            }
        }
        self.ph.step();
        self.seat_people();
        self.ride_people();
        self.rod_walks();
        self.craft_people();
        self.perch_step(move_x.abs() + move_y.abs() > 0.1, pressed);
        self.rod_step(i_held, pressed);
        let (hands, hands_pressed) = (self.input[IN_HANDS] as u32, if first { self.input[IN_HANDS_PRESSED] as u32 } else { 0 });
        self.cam.hold = false;
        self.hands_step(hands, hands_pressed, pressed & B_JUMP != 0, walks);
        self.grips.step();
        self.hands_loose();
        self.board_step();
        self.lids_step();
        self.mirrors_step();
        self.turn_limbs();
        self.props.age(&mut self.ph, world::DT);
        self.hits();
        self.injuries();
        self.drop_loads();
        self.traffic_push();
        self.traffic_watch();
        self.traffic_tend();
        self.health_step();
        self.rage_watch();
        self.rage_follow();
        if let Some(f) = follow {
            // (after the step, with what it follows where it now is)
            let at = match f.body {
                Some(b) if cam_car >= 0 => self.ph.w.bodies[b].translation(),
                _ => f.at,
            };
            let craft = self.craft_follow(cam_car, self.craft_eye);
            self.craft_eye = craft.map_or(0.0, |c| c.0.y);
            let mut f = Follow { at: craft.map_or(at, |c| c.0), ..f };
            self.deck_follow(&mut f);
            self.camera_water();
            // (from the driver's own eyes or the cinematic view, once they sit there; on the way in and out from behind: camera.rs)
            if pressed & B_CAMERA != 0 && self.possessed >= 0 { self.cam.next(); }
            if pressed & B_LID != 0 && on_foot { self.lid_press(); }
            let stand = self.camera_set();
            match self.driver_eyes() {
                _ if stand.is_some() => self.cam.step_stand(stand.unwrap_or_default(), &f),
                Some(e) => self.cam.step_eyes(&e, look_x, look_y),
                None => {
                    let film = self.film();
                    if !film.is_some_and(|q| self.cam.step_cine(&self.ph, Some(&self.water), &q, zoom)) { self.cam.step(&self.ph, &f, look_x, look_y, zoom); }
                }
            }
        }
    }

    /// what the cinematic view films, where that is the view asked for: the player's vehicle, once they sit in it
    fn film(&self) -> Option<camera::Film> {
        if self.cam.kind != camera::CINE || self.board.is_some() { return None; }
        let v = self.vehicles.get(usize::try_from(self.possessed).ok()?)?.as_ref()?;
        let b = &self.ph.w.bodies[v.body];
        let m = &self.models[v.model as usize * MODEL_REC..];
        let (half, at) = match self.craft_follow(self.possessed, self.craft_eye) { Some((at, size, _, _)) => ([size * 0.5, 0.7, (size * 0.13).max(0.5)], at), None => ([m[1] * 0.5, m[3] * 0.5, m[2] * 0.5], b.translation()) };
        // (its own place is on the ground under it, a craft's on the water)
        Some(camera::Film { at: at + Vector::new(0.0, half[1], 0.0), way: b.rotation() * Vector::X, vel: b.linvel(), half, body: v.body })
    }

    /// the player's own eyes, at the wheel, the bars, the helm or the paddle, where that is the view asked for
    fn driver_eyes(&self) -> Option<camera::Eyes> {
        if self.cam.kind != camera::EYES || self.board.is_some() { return None; }
        let v = self.vehicles.get(usize::try_from(self.possessed).ok()?)?.as_ref()?;
        let b = &self.ph.w.bodies[v.body];
        let (at, turn) = (b.translation(), *b.rotation());
        let (head, roll, down) = match v.role {
            // (a motorbike's rider is the model's own, blender/npc/riders.py: the middle of the helmet over the back wheel, and on past its visor)
            vehicle::ROLE_MOTO => (at + turn * Vector::new(self.models[v.model as usize * MODEL_REC + 5] + 0.45, 1.55, 0.0), 0.45, -0.42),
            r => {
                let c = self.chars.get(usize::try_from(self.player).ok()?)?.as_ref().filter(|c| c.shown && c.ragdoll.is_none())?;
                let (roll, down) = match r {
                    vehicle::ROLE_BIKE => (0.45, -0.6),
                    vehicle::ROLE_QUAD => (0.6, -0.5),
                    vehicle::ROLE_BOAT => (0.6, if v.boat.as_ref().is_some_and(|b| b.kind == accra_sea::craft_table::JET) { -0.34 } else { -0.2 }),
                    // (a trotro, a truck, a bus: the eye is high over the dials)
                    4 => (1.0, -0.3),
                    5 => (1.0, -0.24),
                    6 => (1.0, -0.34),
                    _ => (1.0, -0.14),
                };
                (c.head(), roll, down)
            }
        };
        let astride = matches!(v.role, vehicle::ROLE_MOTO | vehicle::ROLE_BIKE | vehicle::ROLE_QUAD) || v.boat.as_ref().is_some_and(|b| b.kind == accra_sea::craft_table::JET);
        Some(camera::Eyes { head, at, turn, roll, down, astride, speed: v.speed })
    }

    /// what the step's contacts did: a vehicle into a person knocks them over; a vehicle's hard contact is an event
    fn hits(&mut self) {
        // (copied out of the event handler's lock into a buffer kept for it: nothing allocated a step)
        self.touch_buf.clear();
        self.touch_buf.extend_from_slice(&self.ph.ev.touches.lock().unwrap());
        // (people of the street's run into, taken once the contacts are read: traffic.rs)
        let mut takes = [(0usize, 0usize); 8];
        let mut n_take = 0;
        // (the game's own people struck, killed or not once the contacts are read: injury.rs)
        let mut struck = [(0usize, 0.0f32, 0i32); 8];
        let mut n_struck = 0;
        for t in self.touch_buf.iter() {
            let Some(a) = self.anim.as_ref() else { break };
            if !t.started {
                continue;
            }
            for (sensor, other) in [(t.a, t.b), (t.b, t.a)] {
                if let Some((k, vs, take)) = self.traffic_touch(sensor, other) {
                    if !take {
                        self.traffic.watch(k, vs);
                    } else if n_take < takes.len() {
                        takes[n_take] = (k, vs);
                        n_take += 1;
                    }
                    continue;
                }
                let Some(k) = self.chars.iter().position(|c| c.as_ref().is_some_and(|c| c.sensor == sensor)) else { continue };
                let Some(car) = self.ph.w.colliders.get(other).and_then(|c| c.parent()) else { continue };
                // (a game vehicle; or, the player on foot being the one who feels them, a car of the street's: -1)
                let Some(vs) = self.vehicles.iter().position(|v| v.as_ref().is_some_and(|v| v.body == car)).map(|v| v as i32)
                    .or_else(|| self.traffic.car_of(car).map(|_| -1)).or_else(|| self.trains.of(car).map(|_| -1)) else { continue };
                // (a craft only when she runs at them: water/people.rs)
                let Some(vel) = self.hull_hit(k, vs, self.ph.w.bodies[car].linvel()) else { continue };
                if vel.length() < tune::get(tune::T::HitMin) {
                    continue;
                }
                let from = self.ph.w.bodies[car].translation();
                if let Some(Some(c)) = self.chars.get_mut(k) {
                    if (c.state == State::Animated || c.state == State::GettingUp) && c.struck(&mut self.ph, a, &self.gaits, vel, from) {
                        c.hit_by = vs;
                        push_ev(&mut self.ev, [EV_DOWN, k as f32, vs as f32, 0.0, 0.0, 0.0, 0.0, 0.0]);
                        if n_struck < struck.len() {
                            struck[n_struck] = (k, Vector::new(vel.x, 0.0, vel.z).length(), vs);
                            n_struck += 1;
                        }
                    }
                }
            }
        }
        for &(k, speed, vs) in &struck[..n_struck] {
            self.injure(k, speed, vs);
        }
        for &(k, vs) in &takes[..n_take] {
            self.take_person(k, vs);
        }
        self.hit_buf.clear();
        self.hit_buf.extend_from_slice(&self.ph.ev.hits.lock().unwrap());
        // (each vehicle's crash settled once a step, however many of its colliders touched: settle)
        let mut settled = 0u32;
        for hi in 0..self.hit_buf.len() {
            let h = self.hit_buf[hi];
            for (mine, other) in [(h.a, h.b), (h.b, h.a)] {
                let Some(body) = self.ph.w.colliders.get(mine).and_then(|c| c.parent()) else { continue };
                let Some(vs) = self.vehicles.iter().position(|v| v.as_ref().is_some_and(|v| v.body == body)) else { continue };
                // (a car of the street's: traffic.rs)
                let street = self.ph.w.colliders.get(other).and_then(|c| c.parent()).and_then(|p| self.traffic.car_of(p));
                if let Some(p) = self.ph.w.colliders.get(other).and_then(|c| c.parent()) { self.train_hit(vs, p, &h); }
                let kind = if street.is_some() { 1.0 } else { match self.ph.w.colliders.get(other) {
                    Some(c) if c.parent().is_some_and(|p| self.vehicles.iter().any(|v| v.as_ref().is_some_and(|v| v.body == p))) => 1.0,
                    Some(c) if c.collision_groups().memberships.bits() & world::G_RAGDOLL != 0 => 2.0,
                    Some(c) if c.collision_groups().memberships.bits() & world::G_DEBRIS != 0 => 3.0,
                    _ => 0.0,
                } };
                // (a compound wall struck: wall_hit, after the step's hits, once a wall piece a step)
                if self.ph.w.colliders.get(other).is_some_and(|c| c.user_data & statics::WALLS_TAG != 0) && self.wall_hits.len() < 8
                    && !self.wall_hits.iter().any(|w| w.0 == other) {
                    let into = if mine == h.a { h.normal } else { -h.normal };
                    self.wall_hits.push((other, vs, h.point, into));
                }
                if let Some((ty, variant, heading)) = self.ph.w.colliders.get(other).and_then(|c| statics::untag(c.user_data)) {
                    if self.breaks.len() < 16 {
                        self.breaks.push((other, vs, ty, variant, heading, h.point));
                    }
                }
                let at = self.ph.w.bodies[body].translation();
                // (the place in city coordinates: f32 keeps a few millimetres at 20 km, enough for a sound or a spark)
                // how sharply the step changed its velocity along the ground: a crash, not the weight of a landing
                let now = self.ph.w.bodies[body].linvel();
                let before = self.vehicles[vs].as_ref().map(|v| v.vel_before).unwrap_or(now);
                let mut dv = Vector::new(now.x - before.x, 0.0, now.z - before.z).length();
                // (a test's car lets go of its autopilot at its first hard contact: braked, or rolling on)
                if dv > 2.0 {
                    if let Some(v) = self.vehicles[vs].as_mut().filter(|v| v.auto.is_some()) {
                        v.free = !v.auto.unwrap().brake_after;
                        v.auto = None;
                    }
                }
                // (an okada of the game's with a rider on it, struck hard: the rider comes off, as a street one's does)
                if dv > tune::get(tune::T::TakeDv) && tune::on(tune::T::RiderThrow) && self.vehicles[vs].as_ref().is_some_and(|v| (v.role == ROLE_MOTO || v.role == ROLE_QUAD) && v.rider) {
                    self.throw_rider(vs, before, now - before);
                }
                // a car of the street's struck hard is the physics' from now on, and the blow is shared with it
                if let Some(k) = street {
                    if dv > tune::get(tune::T::TakeDv) && self.take_car(k, vs, mine, &h) {
                        let now = self.ph.w.bodies[body].linvel();
                        dv = Vector::new(now.x - before.x, 0.0, now.z - before.z).length();
                    }
                }
                // a crash into a car or the world: of the turn, tip and lift the contacts gave, the shares kept
                // (not a craft's: she rides up a beach by the very lift this takes)
                let craft = self.vehicles[vs].as_ref().is_some_and(|v| v.boat.is_some());
                if dv > SETTLE_DV && kind <= 1.0 && settled & (1 << vs) == 0 && !craft {
                    settled |= 1 << vs;
                    self.settle(vs);
                }
                // a dent where it was struck, into the car (in its frame), from a jolt of more than walking pace
                if dv > tune::get(tune::T::DentDv) && !craft {
                    let pose = *self.ph.w.bodies[body].position();
                    let out = if mine == h.a { h.normal } else { -h.normal };
                    if let Some(Some(v)) = self.vehicles.get_mut(vs) {
                        let inv = pose.inverse();
                        damage::add(&mut v.dents, inv * h.point, inv.rotation * -out, dv);
                        v.dented = true;
                        if self.dent_ev.len() < 8 && !self.dent_ev.contains(&(vs as u32)) {
                            self.dent_ev.push(vs as u32);
                        }
                    }
                }
                self.lids_hit(vs, h.point, dv);
                // (what of it suffers, worked out once a step from the hardest: health.rs)
                if !craft { self.health_hit(vs, h.mid, if mine == h.a { -h.normal } else { h.normal }, dv); }
                push_ev(&mut self.ev, [EV_HIT, vs as f32, h.force, kind, (at.x as f64 + self.ph.ox) as f32, at.y, (at.z as f64 - self.ph.oy) as f32, dv]);
                // a tree struck shakes (the page's vegetation): where it stands, the way it was pushed and how hard (a jolt
                // of 0.5 m/s and more: a car leaning on a trunk does not shake it again every step)
                if dv > 0.5 {
                    if let Some(c) = self.ph.w.colliders.get(other).filter(|c| statics::untag(c.user_data).is_some_and(|t| t.0 == TREE)) {
                        let p = c.position().translation;
                        let d = Vector::new(before.x, 0.0, before.z).normalize_or(Vector::X);
                        let s = (Vector::new(before.x, 0.0, before.z).length() / 14.0).clamp(0.15, 1.0);
                        push_ev(&mut self.ev, [EV_SHAKE, (p.x as f64 + self.ph.ox) as f32, p.y, (p.z as f64 - self.ph.oy) as f32, d.x, d.z, s, 0.0]);
                    }
                }
            }
        }
        // cars dented this step
        for k in 0..self.dent_ev.len() {
            let vs = self.dent_ev[k] as usize;
            let model = self.vehicles[vs].as_ref().map(|v| v.model).unwrap_or(0);
            push_ev(&mut self.ev, [EV_DENT, vs as f32, model as f32, 0.0, 0.0, 0.0, 0.0, 0.0]);
        }
        self.dent_ev.clear();
        // street furniture hit hard enough comes loose
        for k in 0..self.breaks.len() {
            let (h, vs, ty, variant, heading, at) = self.breaks[k];
            // (a collider touched at several points in the step is met once)
            if self.breaks[..k].iter().any(|b| b.0 == h) {
                continue;
            }
            match ty {
                JERSEY => self.jersey_hit(h, vs, variant, at),
                RAIL => self.rail_hit(h, vs, at),
                _ => self.knock_loose(h, vs, ty, variant, heading, None),
            }
        }
        self.breaks.clear();
        // walls struck hard enough crack, have holes knocked in, or are broken through
        for k in 0..self.wall_hits.len() {
            let (h, vs, at, into) = self.wall_hits[k];
            self.wall_hit(h, vs, at, into);
        }
        self.wall_hits.clear();
        // people back on their feet
        for (k, c) in self.chars.iter().enumerate() {
            if let Some(c) = c {
                if c.cut && c.state == State::GettingUp {
                    push_ev(&mut self.ev, [EV_UP, k as f32, c.hit_by as f32, 0.0, 0.0, 0.0, 0.0, 0.0]);
                }
            }
        }
    }

    /// Vehicle `vs` crashed this step (into a car, or the world): of the turn about up the contacts gave it the share
    /// veh.hitSpin is kept, of its roll and pitch veh.hitTip, of the upward speed veh.hitLift (Kobina, 5 Nov 2026: "when
    /// I hit another car the impact reaction is too dramatic, like the car just start spinning or summersaulting
    /// violently": a parked car hit head on at 50 km/h turned the car 60 degrees, a street car at 60 spun it at 6.5
    /// rad/s and lifted it 0.37 m). The contacts' push along the ground is kept whole: the car still stops or is
    /// shoved as hard.
    pub(crate) fn settle(&mut self, vs: usize) {
        let Some(Some(v)) = self.vehicles.get(vs) else { return };
        let (w0, u0) = (v.ang_before, v.vel_before);
        let Some(b) = self.ph.w.bodies.get_mut(v.body) else { return };
        let up = *b.rotation() * Vector::Y;
        let dw = b.angvel() - w0;
        let yaw = up * dw.dot(up);
        b.set_angvel(w0 + yaw * tune::get(tune::T::HitSpin) + (dw - yaw) * tune::get(tune::T::HitTip), true);
        let u1 = b.linvel();
        let lift = (u1.y - u0.y.max(0.0)).max(0.0);
        if lift > 0.0 {
            b.set_linvel(u1 - Vector::Y * lift * (1.0 - tune::get(tune::T::HitLift)), true);
        }
    }

    /// A guard rail's span `h`, struck by vehicle `vs` at `at` (physics coordinates): a blow hard enough across it bends
    /// it back the way the car pushed, by the blow's energy (RAIL_BEND, RAIL_MAX): the spans within the bend's reach
    /// stand back with it, eased from the full depth at the blow to nothing at its reach, so the car goes on into the bend
    /// as it would into a rail that gives (not against a step at the next span); the page draws the beams and posts bent
    /// there (EV_BEND: src/game/barriers.ts, src/gen/walls.ts guardLine bend).
    fn rail_hit(&mut self, h: ColliderHandle, vs: usize, at: Vector) {
        let Some(v) = self.vehicles.get(vs).and_then(|v| v.as_ref()) else { return };
        let before = v.vel_before;
        let mass = self.ph.w.bodies[v.body].mass();
        let Some(c) = self.ph.w.colliders.get(h) else { return };
        let pose = *c.position();
        let n = pose.rotation * Vector::Z;
        let n = Vector::new(n.x, 0.0, n.z).normalize_or(Vector::Z);
        let vn = before.x * n.x + before.z * n.z;
        let e = 0.5 * mass * vn * vn;
        if e < RAIL_BEND.0 {
            return;
        }
        let depth = (e / RAIL_BEND.1).min(RAIL_MAX);
        let reach = 3.0 + 4.0 * depth / RAIL_MAX;
        let push = n * vn.signum();
        let along = pose.rotation * Vector::X;
        let along = Vector::new(along.x, 0.0, along.z).normalize_or(Vector::X);
        // (where it was struck, on the rail's line)
        let rel = at - pose.translation;
        let hit = pose.translation + along * (rel.x * along.x + rel.z * along.z);
        // the spans about the blow: every rail span of the chunks held within the reach (and its own half) of it, running
        // the same way, each moved and turned so both its ends lie on the bend (eased from the full depth at the blow to
        // nothing at its reach): the rail stays one line, with no step at a span's end for the car to catch. A span stands
        // back only as far as the deepest blow it has had at each end (a car sliding on along it strikes it every step).
        let curve = |s: f32| if s.abs() >= reach { 0.0 } else { depth * (0.5 + 0.5 * (std::f32::consts::PI * s / reach).cos()) };
        let mut moved = 0;
        for k in self.statics.cols() {
            let Some(o) = self.ph.w.colliders.get(k) else { continue };
            if !statics::untag(o.user_data).is_some_and(|t| t.0 == RAIL) {
                continue;
            }
            let i = self.rail_bent.iter().position(|b| b.0 == k);
            let orig = i.map(|i| self.rail_bent[i].1).unwrap_or(*o.position());
            let p = orig.translation;
            let d = Vector::new(p.x - hit.x, 0.0, p.z - hit.z);
            let half = statics::half_along(o.shape());
            if d.length() > reach + half + 0.5 {
                continue;
            }
            let oa = orig.rotation * Vector::X;
            let dot = oa.x * along.x + oa.z * along.z;
            if dot.abs() < 0.9 {
                continue;
            }
            // (its ends along the rail from the blow: its own +x end, its -x end)
            let sm = d.x * along.x + d.z * along.z;
            let (w1, w0) = (curve(sm + half * dot), curve(sm - half * dot));
            let (h0, h1) = i.map(|i| (self.rail_bent[i].2, self.rail_bent[i].3)).unwrap_or((0.0, 0.0));
            let (n0, n1) = (w0.max(h0), w1.max(h1));
            if n0 < h0 + 0.02 && n1 < h1 + 0.02 {
                continue;
            }
            if moved < 16 {
                self.rail_moves[moved] = (k, Vector::new(n0, n1, 0.0));
                moved += 1;
                match i {
                    Some(i) => { self.rail_bent[i].2 = n0; self.rail_bent[i].3 = n1; }
                    None if self.rail_bent.len() < 512 => self.rail_bent.push((k, orig, n0, n1)),
                    None => {}
                }
            }
        }
        for &(k, w) in &self.rail_moves[..moved] {
            let Some(orig) = self.rail_bent.iter().find(|b| b.0 == k).map(|b| b.1) else { continue };
            if let Some(o) = self.ph.w.colliders.get_mut(k) {
                let half = statics::half_along(o.shape());
                let a0 = orig.rotation * Vector::X;
                let a1 = (a0 * (2.0 * half) + push * (w.y - w.x)).normalize_or(a0);
                let turn = Rotation::from_rotation_arc(a0, a1);
                o.set_position(Pose::from_parts(orig.translation + push * ((w.x + w.y) * 0.5), turn * orig.rotation));
            }
        }
        if moved == 0 {
            return;
        }
        let east = hit.x as f64 + self.ph.ox;
        let north = self.ph.oy - hit.z as f64;
        push_ev(&mut self.ev, [EV_BEND, east as f32, hit.y, -north as f32, push.x, push.z, depth, reach]);
    }

    /// A jersey unit `h`, struck by vehicle `vs` at `at` (physics coordinates): by the blow's energy across it
    /// (JERSEY_DAMAGE) it cracks where it was struck, or pieces of its top break off there (the harder the blow, the more
    /// likely), or a large part of its top does; the unit stays where it stands and stops the car as it did. The pieces
    /// fly off loose (DEBRIS 0); the page draws the crack or the break on the unit (EV_DAMAGE, src/game/barriers.ts).
    fn jersey_hit(&mut self, h: ColliderHandle, vs: usize, _variant: u32, at: Vector) {
        let Some(v) = self.vehicles.get(vs).and_then(|v| v.as_ref()) else { return };
        let (before, body) = (v.vel_before, v.body);
        let car = self.ph.w.bodies[body].mass();
        let Some(c) = self.ph.w.colliders.get(h) else { return };
        let pose = *c.position();
        let n = pose.rotation * Vector::Z;
        let n = Vector::new(n.x, 0.0, n.z).normalize_or(Vector::Z);
        let vn = before.x * n.x + before.z * n.z;
        let e = 0.5 * car * vn * vn;
        if e < JERSEY_DAMAGE.0 {
            return;
        }
        let into = n * vn.signum();
        // (the same blow at the same place breaks the same way: the dice from where it struck)
        let r = Self::dice(at, 0x6a65);
        let chip = ((e - JERSEY_DAMAGE.1) / (JERSEY_DAMAGE.2 - JERSEY_DAMAGE.1)).clamp(0.0, 1.0) * JERSEY_CHIP_MAX;
        let level = if e >= JERSEY_DAMAGE.2 && r < 0.8 { 3 } else if e >= JERSEY_DAMAGE.1 && r < chip { 2 } else { 1 };
        // (the top's edge on the struck side, where pieces break from)
        let top = c.compute_aabb().maxs.y;
        let edge = Vector::new(at.x, top - 0.12, at.z) - into * 0.12;
        if level >= 2 && self.wall_debris {
            let (count, kg) = if level == 3 { (4 + (r * 10.0) as usize % 3, 30.0) } else { (1 + (r * 7.0) as usize % 3, 9.0) };
            let speed = Vector::new(before.x, 0.0, before.z).length();
            self.debris(edge, before * 0.25 + into * (0.6 + speed * 0.05) + Vector::Y * 1.2, count, 0, [0.12, 0.08, 0.1], kg, r);
        }
        self.damage_ev(at, into, level as f32 + 10.0, e);
    }

    /// A compound wall struck by vehicle `vs` at `at` (its walls mesh collider `h`; `into` the way into the wall): by
    /// the blow's energy across the wall and the wall's material (strength), it cracks, has a hole knocked in, or is
    /// broken through: then the collider is made again without the wall there (statics breach), the car goes on through,
    /// slowed by breaking it and by what it shoves, and the wall's pieces fly ahead of it (DEBRIS). The page draws the
    /// crack, the hole or the gap with its broken ends and rubble (EV_DAMAGE, src/game/barriers.ts).
    fn wall_hit(&mut self, h: ColliderHandle, vs: usize, at: Vector, into: Vector) {
        let Some(v) = self.vehicles.get(vs).and_then(|v| v.as_ref()) else { return };
        let (before, ang_before, body) = (v.vel_before, v.ang_before, v.body);
        let car = self.ph.w.bodies[body].mass();
        let into = Vector::new(into.x, 0.0, into.z).normalize_or(Vector::X);
        let vn = (before.x * into.x + before.z * into.z).max(0.0);
        let e = 0.5 * car * vn * vn;
        let Some(c) = self.ph.w.colliders.get(h) else { return };
        let local = at - c.position().translation;
        let mat = self.statics.wall_mat(&self.ph, h, local);
        let Some(st) = strength(mat) else { return };
        let r = Self::dice(at, 0x7761);
        let f = 0.75 + 0.5 * r;
        if e < st.crack * f {
            return;
        }
        let level = if e >= st.breach * f { 3 } else if e >= st.hole * f { 2 } else { 1 };
        if level == 3 {
            // through: the wall goes for a car's width and more, the harder the wider, as wide as it is drawn (accra-gen
            // crash.rs breach_half; until 27 Dec 2026 a width of its own, up to 0.3 m a side less), about where the car's
            // middle meets it (the contact is at a corner of its bumper)
            let half = 1.4 + (e / 150_000.0).min(0.8);
            let along = Vector::new(into.z, 0.0, -into.x);
            let mid = self.ph.w.bodies[body].translation();
            let centre = local + along * (mid - at).dot(along);
            self.statics.breach(&mut self.ph, h, centre, along, half, 1.2);
            // (the car: what breaking it took, then its push shared with what it shoves)
            let flat = Vector::new(before.x, 0.0, before.z);
            let left = (flat.length_squared() - 2.0 * st.breach * f / car).max(0.0).sqrt() / flat.length().max(1e-3);
            let keep = car / (car + st.mass);
            if let Some(b) = self.ph.w.bodies.get_mut(body) {
                let u = b.linvel();
                let w = flat * (left * keep);
                b.set_linvel(Vector::new(w.x, u.y, w.z), true);
                b.set_angvel(ang_before, true);
            }
            let n = 5 + ((e / 15_000.0) as usize).min(7);
            let ahead = flat * (left * keep * 0.9);
            let gap = at + along * (mid - at).dot(along);
            // (a sheet's or a railing's pieces here always: the page's fracture is for blockwork and concrete)
            if self.wall_debris || st.debris >= 3 {
                self.debris(gap + into * 0.2, ahead + Vector::Y * 1.0, n, st.debris, st.half, st.kg, r);
            }
            self.damage_ev(gap, into, level as f32 + 100.0 * mat as f32, e);
            return;
        } else if level == 2 && st.debris != 3 && (self.wall_debris || st.debris >= 3) {
            // a hole knocked in: a few pieces fall out on the far side
            let n = 2 + (r * 7.0) as usize % 3;
            self.debris(at + into * 0.3, into * (1.0 + vn * 0.15) + Vector::Y * 0.5, n, st.debris, st.half, st.kg, r);
        }
        self.damage_ev(at, into, level as f32 + 100.0 * mat as f32, e);
    }

    /// a number from 0 to 1 for a blow at `at` (each half metre its own), salted
    fn dice(at: Vector, salt: u32) -> f32 {
        let k = ((at.x * 2.0).floor() as i32 as u32).wrapping_mul(73_856_093) ^ ((at.z * 2.0).floor() as i32 as u32).wrapping_mul(19_349_663) ^ salt;
        (hash32(k) & 0xffff) as f32 / 65_536.0
    }

    /// `n` pieces of a wall or a barrier (DEBRIS variant `what`, half sizes `half`, `kg` each) thrown from `at` at about
    /// `vel`, spread and turning; they lie a while and go (props.rs age), as knocked-down furniture does
    fn debris(&mut self, at: Vector, vel: Vector, n: usize, what: u32, half: [f32; 3], kg: f32, r: f32) {
        for k in 0..n {
            let q = hash32((r * 65_536.0) as u32 ^ (k as u32).wrapping_mul(0x9e37_79b9));
            let u = |b: u32| ((q >> b) & 255) as f32 / 255.0 - 0.5;
            let s = 0.7 + 0.6 * (u(24) + 0.5);
            let h = [half[0] * s, half[1] * s, half[2] * s];
            let p = at + Vector::new(u(0) * 0.6, u(8) * 0.4 + 0.1, u(16) * 0.6);
            let vv = vel + Vector::new(u(4) * 2.5, (u(12) + 0.5) * 1.5, u(20) * 2.5);
            let spin = Vector::new(u(2) * 8.0, u(10) * 8.0, u(18) * 8.0);
            let rot = Rotation::from_rotation_y(u(6) * 6.28);
            // (small pieces are not pushed about by cars: under a wheel they made it jump)
            let meets = if kg < 20.0 { world::G_ALL & !world::G_VEHICLE } else { world::G_ALL };
            self.props.loose(&mut self.ph, SharedShape::cuboid(h[0], h[1], h[2]), Pose::IDENTITY, p, rot, kg * s * s * s, vv, spin,
                10 + DEBRIS as u16, what as f32, h[0], 0.0, h[1] * 1000.0 + h[2], meets, 0.4);
        }
    }

    /// EV_DAMAGE for a blow at `at` (physics coordinates) pushing `into`, its level and what (see EV_DAMAGE), energy `e` J
    fn damage_ev(&mut self, at: Vector, into: Vector, level: f32, e: f32) {
        let east = at.x as f64 + self.ph.ox;
        let north = self.ph.oy - at.z as f64;
        push_ev(&mut self.ev, [EV_DAMAGE, east as f32, at.y, -north as f32, into.x, into.z, level, e / 1000.0]);
    }

    /// A piece of street furniture `h`, hit by vehicle `vs`, comes loose if the vehicle came fast enough for its kind:
    /// a sign gives at walking pace, a direction board at 11 km/h, a street light at 18, a traffic light at 29, a palm
    /// or a medium billboard at 32, an overhead board's mast at 36 (slower, it stops the car as a wall does; a large
    /// billboard's mast always does); a utility pole by the blow's energy, leaning over first (pole_hit). The static collider goes, a loose body of the same shape takes its
    /// place moving with the car, and the car keeps its momentum less what it gave (it goes through rather than
    /// stopping dead).
    /// (`blown`: by a blast instead, going so: health.rs; `vs` is nobody then)
    fn knock_loose(&mut self, h: ColliderHandle, vs: usize, ty: u32, variant: u32, heading: f32, blown: Option<Vector>) {
        // (a utility pole leans over before it comes down)
        if (ty == 3 || ty == 4) && !self.pole_hit(h, vs, variant) {
            return;
        }
        let trunk = self.ph.w.colliders.get(h).and_then(|c| c.shape().as_capsule()).map(|c| c.radius).unwrap_or(0.0);
        // (speed needed m/s, mass kg) by type: src/render/props.ts PROP
        let (need, mass) = match ty {
            // (a tree, by its trunk: a sapling, a young tree, a street tree; one over 0.6 m across stops the car)
            TREE => match trunk {
                r if r < 0.12 => (5.0, 150.0),
                r if r < 0.2 => (8.0, 400.0),
                r if r < 0.3 => (12.0, 900.0),
                _ => return,
            },
            0..=2 => (5.0, 180.0),
            // (a utility pole: pole_hit has said it comes down)
            3 | 4 => (0.0, 450.0),
            // (a signal's mast, its archetype 0 .. 2, a steel pole to a 7 m arm; a corner post, 3)
            5 if variant < 3 => (10.0, 450.0),
            5 => (5.0, 90.0),
            6..=10 => (2.0, 25.0),
            // (a medium billboard on its two legs; the large one's steel mast stops a car as a wall does)
            13 => (9.0, 600.0),
            // (an advert stand of the editor's: a lightbox on its post, steel and glass; a chalk board, wood)
            AD_STAND => match variant & 15 {
                5 => (5.0, 140.0),
                6 => (1.0, 14.0),
                _ => (9.0, 600.0),
            },
            // (the signs' renderer's own: an overhead board's mast as a signal's, a direction board on its two posts, a
            // plate on a post)
            ROADSIGN => match variant & 7 {
                7 => (10.0, 450.0),
                5 | 6 => (3.0, 90.0),
                _ => (2.0, 25.0),
            },
            // (a bus shelter: steel on footings; a car slower than this stops against it)
            11 => (9.0, 500.0),
            14 => (6.0, 900.0),
            15 => (2.5, 200.0),
            16 => (1.5, 40.0),
            // (by the box round it: a table and its umbrella, a booth, a wooden kiosk, a container, as the three above were)
            STAND => {
                let b = self.ph.w.colliders.get(h).and_then(|c| c.shape().as_cuboid()).map_or(1.0, |c| c.half_extents.x * c.half_extents.y * c.half_extents.z * 8.0);
                ((1.2 + b * 0.16).min(6.5), (25.0 + b * 26.0).min(950.0))
            }
            18 => (9.0, 400.0),
            19 => (3.0, 60.0),
            _ => return,
        };
        let by = self.vehicles.get(vs).and_then(|v| v.as_ref()).filter(|_| blown.is_none()).map(|v| (v.body, v.vel_before, v.ang_before));
        let Some(before) = blown.or(by.map(|b| b.1)) else { return };
        let speed = Vector::new(before.x, 0.0, before.z).length();
        if speed < need {
            return;
        }
        let Some(c) = self.ph.w.colliders.get(h) else { return };
        let shape = c.shared_shape().clone();
        let cpose = *c.position();
        let (more, scale, tall) = statics::tag_tree(c.user_data);
        // the model's frame: turned by its heading (as src/render/props.ts draws it), its base under the centre
        let half = c.compute_aabb().half_extents().y;
        let rot = Rotation::from_rotation_y(-heading);
        let mut local = Pose::from_parts(Vector::ZERO, rot.inverse() * cpose.rotation);
        let (mut at, mut lift, mut size) = (cpose.translation, half, half * 2.0);
        let shape = if ty == TREE {
            // a tree: its whole height (its collider stops at 4 m) and its crown (a box: a ball rolled on for ever),
            // centred on half its height, so it lies on its crown as the model does; drawn by its scale
            let tall = tall.max(half * 2.0);
            at += Vector::new(0.0, tall * 0.5 - half, 0.0);
            lift = tall * 0.5;
            size = scale;
            local = Pose::IDENTITY;
            SharedShape::compound(vec![
                (Pose::IDENTITY, SharedShape::capsule_y((tall * 0.5 - trunk).max(0.0), trunk.max(0.05))),
                (Pose::from_translation(Vector::new(0.0, tall * 0.25, 0.0)), SharedShape::cuboid((tall * 0.28).max(0.7), (tall * 0.2).max(0.5), (tall * 0.28).max(0.7))),
            ])
        } else {
            // (with what stands out at its top: props.rs crown)
            let top = props::crown(ty, variant, half);
            if top.is_empty() {
                shape
            } else {
                let mut parts = Vec::with_capacity(top.len() + 1);
                parts.push((local, shape));
                parts.extend(top);
                local = Pose::IDENTITY;
                SharedShape::compound(parts)
            }
        };
        // (a blast's push as a car's that weighs as much as the thing does)
        let (body, turn_before, turn_now, car_mass) = by.and_then(|b| self.ph.w.bodies.get(b.0).map(|c| (c.linvel(), b.2, c.angvel(), c.mass()))).unwrap_or((Vector::ZERO, Vector::ZERO, Vector::ZERO, mass));
        // (what the car keeps of its speed: shared with what it knocked loose; breaking a rooted trunk costs it more)
        let keep = car_mass / (car_mass + mass) * if ty == TREE { 0.65 } else { 1.0 };
        // tipping over the way it is pushed: about the level axis across the push. A pole sheared at its foot is
        // carried with the car and its top lags (it falls back onto the bonnet); a tree, rooted, is pushed over about
        // its foot, its top going over forwards, away from the car (as a whole body it flipped onto its crown)
        let dir = Vector::new(before.x, 0.0, before.z).normalize_or(Vector::X);
        let (vel, spin) = if ty == TREE {
            let w = speed * 0.25 / lift.max(0.5);
            (dir * (w * lift), Vector::Y.cross(dir) * w)
        } else {
            (before * keep + Vector::new(0.0, speed * 0.12, 0.0), Vector::Y.cross(dir) * (speed / (lift * 2.0).max(0.5)) * -0.6)
        };
        let east = cpose.translation.x as f64 + self.ph.ox;
        let north = self.ph.oy - cpose.translation.z as f64;
        self.statics.take(&mut self.ph, h, east, north);
        // (a fallen tree is not pushed along by cars: they drive over it on their wheels, or it would be shoved under them
        // and flipped onto its crown)
        let meets = if ty == TREE { world::G_ALL & !world::G_VEHICLE } else { world::G_ALL };
        // (and its crown drags: without, the crown struck the ground first and the tree went on over it onto its head)
        let damping = if ty == TREE { 2.5 } else { 0.3 };
        // (a billboard or advert stand: where it stood, so it is drawn as the stand that was there: AD_STAND)
        let (size, more) = if ty == 13 || ty == AD_STAND || ty == STAND { (east as f32, north as f32) } else { (size, more as f32) };
        self.props.loose(&mut self.ph, shape, local, at, rot, mass, vel, spin, 10 + ty as u16, variant as f32, size, lift, more, meets, damping);
        // the car carries on, slowed by what it shared. The step met the furniture as a wall: it stopped the corner that
        // struck it and turned the car about that corner (a 25 kg sign clipped at 60 km/h spun it round and sent it on
        // backwards). Of that turn the car keeps the share of the blow the furniture took, the speed it lost over what
        // the wall took from it.
        if let Some(b) = by.and_then(|b| self.ph.w.bodies.get_mut(b.0)) {
            let v2 = before * keep;
            let lost = Vector::new(before.x - body.x, 0.0, before.z - body.z).length();
            let share = if lost > 1e-3 { (speed * (1.0 - keep) / lost).min(1.0) } else { 0.0 };
            b.set_linvel(Vector::new(v2.x, body.y, v2.z), true);
            b.set_angvel(turn_before + (turn_now - turn_before) * share, true);
        }
        push_ev(&mut self.ev, [EV_BREAK, ty as f32, variant as f32, east as f32, cpose.translation.y - half, -north as f32, speed, if by.is_some() { vs as f32 } else { -1.0 }]);
    }

    /// A utility pole struck by vehicle `vs` (Kobina, 7 Nov 2026: "wood and concrete poles can be knocked by cars. they
    /// either tilt in place or fall; with their cable moved to match new position. it takes a lot more force to knock
    /// them down compared to street light poles"): by the blow's energy along the ground (POLE_WOOD, POLE_CONCRETE: its
    /// variant's low bit is timber) it stands, and the car stops as at a wall; or it leans over about its foot, away
    /// from the car, the same collider turned (EV_LEAN, remembered for its chunk's return: statics.rs Lean); or it comes
    /// down (true: knock_loose takes it on), as it does once the leans of its blows together pass POLE_DOWN_DEG.
    fn pole_hit(&mut self, h: ColliderHandle, vs: usize, variant: u32) -> bool {
        let Some(v) = self.vehicles.get(vs).and_then(|v| v.as_ref()) else { return false };
        let flat = Vector::new(v.vel_before.x, 0.0, v.vel_before.z);
        let speed = flat.length();
        let mass = self.ph.w.bodies.get(v.body).map_or(1200.0, |b| b.mass());
        let e = 0.5 * mass * speed * speed;
        let (lean, down) = if variant & 1 == 1 { POLE_WOOD } else { POLE_CONCRETE };
        if e < lean {
            return false;
        }
        let Some(c) = self.ph.w.colliders.get(h) else { return false };
        let pose = *c.position();
        let half = c.shape().as_capsule().map_or(c.compute_aabb().half_extents().y, |s| s.half_height() + s.radius);
        let foot = pose.translation - pose.rotation * (Vector::Y * half);
        let (east, north) = (foot.x as f64 + self.ph.ox, self.ph.oy - foot.z as f64);
        let at = self.statics.leans.iter().position(|l| (l.east - east).abs() < 0.6 && (l.north - north).abs() < 0.6);
        let (ox, oz) = at.map_or((0.0, 0.0), |i| (self.statics.leans[i].x, self.statics.leans[i].z));
        let dir = flat / speed.max(1e-3);
        let add = (POLE_LEAN_DEG + (POLE_LEAN_MAX - POLE_LEAN_DEG) * ((e - lean) / (down - lean)).min(1.0)).to_radians();
        let (lx, lz) = (ox + dir.x * add, oz + dir.z * add);
        let a = (lx * lx + lz * lz).sqrt();
        if e >= down || a >= POLE_DOWN_DEG.to_radians() {
            if let Some(i) = at {
                self.statics.leans.swap_remove(i);
            }
            return true;
        }
        if let Some(c) = self.ph.w.colliders.get_mut(h) {
            c.set_position(statics::leant(foot + Vector::Y * half, half, Rotation::IDENTITY, lx, lz));
        }
        match at {
            Some(i) => {
                self.statics.leans[i].x = lx;
                self.statics.leans[i].z = lz;
            }
            None if self.statics.leans.len() < 4096 => self.statics.leans.push(statics::Lean { east, north, x: lx, z: lz }),
            None => {}
        }
        push_ev(&mut self.ev, [EV_LEAN, east as f32, foot.y, -north as f32, lx / a, lz / a, a, vs as f32]);
        false
    }

    // ---- damage (damage.rs)

    /// a vehicle model's own vertices (x, y, z), normals, triangles and each vertex's part byte (its aPM.x: the part, 128 a
    /// wheel's), from the page
    pub fn set_mesh(&mut self, model: u32, pos: &[f32], nrm: &[f32], idx: &[u32], part: &[u8]) {
        let m = model as usize;
        if self.bases.len() <= m {
            self.bases.resize_with(m + 1, || None);
        }
        self.bases[m] = Some(damage::Base::new(pos.to_vec(), nrm.to_vec(), idx.to_vec(), part.to_vec()));
    }
    pub fn has_mesh(&self, model: u32) -> bool {
        self.bases.get(model as usize).is_some_and(|b| b.is_some())
    }
    /// Works the vehicle in `slot`'s dents into its model: the floats written (def_pos_ptr, def_nrm_ptr), 0 if it has no
    /// model's vertices yet or nothing new.
    pub fn deform(&mut self, slot: u32) -> usize {
        let Some(Some(v)) = self.vehicles.get_mut(slot as usize) else { return 0 };
        let Some(Some(b)) = self.bases.get(v.model as usize) else { return 0 };
        if !v.dented {
            return 0;
        }
        v.dented = false;
        let (nose, tail) = (v.wheels[0].mount.x, v.wheels[v.n - 1].mount.x);
        let blown = v.health.blown.then(|| [if v.health.tail_engined(v.role) { tail } else { nose }, tail]);
        damage::deform(b, &v.dents, blown, &mut self.def_pos, &mut self.def_nrm, &mut self.def_moved, &mut self.def_broken, &mut self.def_hit);
        self.def_pos.len()
    }
    /// what of each vertex is broken (damage.rs BROKE_*), a byte a vertex, after deform
    pub fn def_broken_ptr(&self) -> *const u8 {
        self.def_broken.as_ptr()
    }
    pub fn def_pos_ptr(&self) -> *const f32 {
        self.def_pos.as_ptr()
    }
    pub fn def_nrm_ptr(&self) -> *const f32 {
        self.def_nrm.as_ptr()
    }

    // ---- what the graphs call (src/game/graph/runtime.ts). Handles are slots; -1 is none. Places come back through
    // `scratch` (city coordinates, three.js axes, absolute).

    pub fn ev_ptr(&self) -> *const f32 {
        self.ev.as_ptr()
    }
    /// floats of events since they were last cleared (EV_REC each): the step's, and what the graphs' calls did before it
    pub fn ev_len(&self) -> usize {
        self.ev.len()
    }
    /// the events have been read
    pub fn ev_clear(&mut self) {
        self.ev.clear();
    }
    pub fn scratch(&self, i: usize) -> f64 {
        self.scratch[i.min(15)]
    }
    fn put(&mut self, p: Vector) {
        self.scratch[0] = p.x as f64 + self.ph.ox;
        self.scratch[1] = p.y as f64;
        self.scratch[2] = p.z as f64 - self.ph.oy;
    }

    /// where the free camera looks, on the collision world (in scratch 0 .. 2, the surface's normal in 3 .. 5)
    pub fn camera_hit(&mut self) -> bool {
        // (past people's sensors, the player's vehicle and the player's body when it is down: the place beyond them)
        let mut filter = QueryFilter::default().exclude_sensors().groups(world::groups(world::G_ALL, world::G_GROUND | world::G_BUILDING | world::G_PROP | world::G_VEHICLE | world::G_DEBRIS));
        if let Some(v) = self.veh(self.possessed) {
            filter = filter.exclude_rigid_body(v.body);
        }
        match self.ph.w.cast_ray_and_get_normal(&Ray::new(self.eye, self.dir), 3000.0, true, filter) {
            Some((_, hit)) => {
                let p = self.eye + self.dir * hit.time_of_impact;
                self.put(p);
                self.scratch[3] = hit.normal.x as f64;
                self.scratch[4] = hit.normal.y as f64;
                self.scratch[5] = hit.normal.z as f64;
                true
            }
            None => false,
        }
    }

    /// where the page's camera is (a city point), in scratch 0 .. 2
    pub fn camera_eye(&mut self) {
        let e = self.eye;
        self.put(e);
    }

    /// the way the camera looks (the game's while it follows the player, else the free one's), in scratch 0 .. 2
    pub fn camera_forward(&mut self) {
        let f = if self.possessed >= 0 || self.player >= 0 { self.cam.view() } else { self.dir };
        self.scratch[0] = f.x as f64;
        self.scratch[1] = f.y as f64;
        self.scratch[2] = f.z as f64;
    }

    /// The nearest road to a city point (within 150 m), as a place to put something: a vehicle (`person` false) in the
    /// kerb-side lane of the way it faces (vehicles keep right), a person at the road's edge; facing along the road the
    /// way nearest `heading` (clockwise from north; a one-way road's own way). On the road's surface: of the decks and
    /// the ground under that point, the one nearest the point's height. The point (city) in scratch 0 .. 2, the heading
    /// in 3; false, with nothing written, when no road is near.
    pub fn road_near(&mut self, x: f64, y: f64, z: f64, heading: f32, person: bool) -> bool {
        self.road_at(x, y, z, heading, person, 150.0)
    }

    /// the player on foot at a city point, facing `heading` (clockwise from north); any person it was before goes
    pub fn player_spawn(&mut self, x: f64, y: f64, z: f64, heading: f32) -> i32 {
        if self.player >= 0 {
            if let Some(Some(c)) = self.chars.get_mut(self.player as usize) {
                c.remove(&mut self.ph);
            }
            self.chars[self.player as usize] = None;
        }
        self.possessed = -1;
        self.rides = false;
        self.board = None;
        self.sailor = None;
        self.errand_over();
        self.player = self.char_spawn(self.look.0, self.look.1, x, y, z, heading);
        // (somewhere new: the camera cuts to behind them rather than swinging round)
        self.cam.cut();
        self.player
    }

    /// the vehicle nearest the player (or, with no player, the camera's focus) within `radius` metres of its edge: one
    /// of the game's, or a street car standing nearer, which becomes the game's for it (traffic.rs)
    pub fn nearest_vehicle(&mut self, radius: f32) -> i32 {
        let me = match self.chars.get(self.player.max(0) as usize).and_then(|c| c.as_ref()).filter(|_| self.player >= 0) {
            Some(c) => c.pos,
            None => self.ph.to_phys(self.focus[0], -self.focus[1], 0.0),
        };
        // (on a craft's deck: she herself, her wheel or her rail: craft_ride.rs)
        if let Some(s) = self.sailor.filter(|s| s.doing != craft_ride::Doing::Walk) {
            return s.slot as i32;
        }
        // (a craft from the water: swum to, so from further off: water/people.rs)
        let afar = self.swims_to(radius);
        let mut best = (-1i32, f32::MAX);
        for (k, v) in self.vehicles.iter().enumerate() {
            let Some(v) = v else { continue };
            if k as i32 == self.possessed || v.health.n[HL_BURNT] >= 1.0 {
                continue;
            }
            let t = self.ph.w.bodies[v.body].translation();
            let m = &self.models[v.model as usize * MODEL_REC..];
            let gap = self.craft_gap(k, me);
            let d = gap.unwrap_or((Vector::new(t.x - me.x, 0.0, t.z - me.z)).length() - m[1] * 0.5);
            if d < if gap.is_some() { afar } else { radius } && d < best.1 {
                best = (k as i32, d);
            }
        }
        // (a street car standing nearer: traffic.rs)
        if let Some((s, _)) = self.street_car_near(me, best.1.min(radius)) {
            return s as i32;
        }
        // (one of the page's placed craft, the game's from now on)
        if best.0 < 0 {
            if let Some(s) = self.craft_take(me, afar) {
                return s;
            }
        }
        // (none that near: the one they were on last, from further away, walked to: thrown off a bike, they land metres
        // from it)
        if best.0 < 0 && self.last_ridden >= 0 && self.last_ridden != self.possessed {
            if let Some(v) = self.veh(self.last_ridden) {
                let t = self.ph.w.bodies[v.body].translation();
                let m = &self.models[v.model as usize * MODEL_REC..];
                if Vector::new(t.x - me.x, 0.0, t.z - me.z).length() - m[1] * 0.5 < LAST_R {
                    return self.last_ridden;
                }
            }
        }
        best.0
    }

    /// the player gets in at the wheel of `slot` (on foot and standing; or with no person, straight in): walking to
    /// its door, opening it, getting in and shutting it (board.rs), or seated at once (`now`: a test's or a dev key's;
    /// a motorbike's, or a vehicle with no seat, always). True when it began.
    pub fn enter_vehicle(&mut self, slot: i32, now: bool) -> bool {
        // (and none that is burnt out: health.rs)
        if slot < 0 || !self.vehicles.get(slot as usize).is_some_and(|v| v.as_ref().is_some_and(|v| v.health.n[HL_BURNT] < 1.0)) || self.board.is_some() {
            return false;
        }
        if self.afloat(slot).is_some() {
            // (from the water: swum to, and climbed into over her side: water/people.rs)
            if !now && self.swim_to(slot as usize) {
                return true;
            }
            return self.craft_enter(slot as usize, now);
        }
        self.sailor = self.sailor.filter(|s| s.doing != craft_ride::Doing::Walk);
        if !now && self.board_in(slot as usize) {
            return true;
        }
        // (a bike: walked to, by its saddle, first: ride.rs)
        if !now && self.vehicles[slot as usize].as_ref().is_some_and(|v| astride(v.role)) && self.bike_walk(slot as usize) {
            return true;
        }
        if self.player >= 0 {
            let Some(Some(c)) = self.chars.get_mut(self.player as usize) else { return false };
            if c.state != State::Animated {
                return false;
            }
            let me = c.pos;
            c.seat(&mut self.ph, true, me, 0.0);
        }
        // (a bike lying where it fell: picked up as they get on, ride.rs)
        self.pick_up(slot as usize);
        self.possessed = slot;
        self.last_ridden = slot;
        self.take_wheel(slot as usize);
        self.ride_begin();
        true
    }

    /// the player gets out of what it drives, beside the driver's door (on the left: they drive on the right): braking to
    /// a stop, opening the door, stepping out and shutting it (board.rs), or out at once (`now`)
    pub fn exit_vehicle(&mut self, now: bool) -> bool {
        if self.possessed < 0 || self.board.is_some() {
            return false;
        }
        if self.leaving.is_some() {
            return true;
        }
        if self.afloat(self.possessed).is_some() {
            return self.craft_leave(now);
        }
        // (in deep water nobody steps out onto the ground: water/cars.rs)
        let wet = self.car_wet(self.possessed);
        let now = now || wet.is_some();
        if !now && self.board_out() {
            return true;
        }
        // (moving, on a bike or in what has no door to walk through: braked to a stop first, then off beside it; they
        // were put down where F was pressed while it went on without them, tens of metres at speed)
        if !now && !self.vehicle_upset(self.possessed) && self.veh(self.possessed).is_some_and(|v| v.speed.abs() > LEAVE_V) {
            self.leaving = Some(0.0);
            return true;
        }
        let slot = self.possessed as usize;
        let Some(Some(v)) = self.vehicles.get(slot) else { return false };
        let b = &self.ph.w.bodies[v.body];
        let m = &self.models[v.model as usize * MODEL_REC..];
        // (off a bicycle: beside it, by its saddle)
        let side = if v.role == ROLE_QUAD { Vector::new(-0.15, 0.0, -(m[2] * 0.5 + 0.42)) } else if v.role == ROLE_BIKE { Vector::new(-0.2, 0.0, -(m[2] * 0.5 + 0.2)) } else { Vector::new(m[4] * 0.15, 0.0, -(m[2] * 0.5 + 0.55)) };
        let mut at = b.translation() + b.rotation() * side;
        // (somebody lying there, or a wall: off the other side, or behind: tossed.rs)
        if astride(v.role) {
            let ways = [side, Vector::new(side.x, 0.0, -side.z), Vector::new(-(m[1] * 0.5 + 0.45), 0.0, 0.0), Vector::new(m[1] * 0.5 + 0.45, 0.0, 0.0)];
            if let Some(free) = ways.into_iter().map(|w| b.translation() + b.rotation() * w).find(|&p| self.room_at(p.with_y(self.craft_ground(p, slot).unwrap_or(p.y)), slot)) { at = free; }
        }
        let f = b.rotation() * Vector::X;
        let heading = f.x.atan2(f.z);
        let ground = self.ph.w.cast_ray(&Ray::new(at + Vector::new(0.0, 2.0, 0.0), -Vector::Y), 6.0, true, QueryFilter::default().exclude_rigid_body(v.body))
            .map(|(_, t)| at.y + 2.0 - t).unwrap_or(at.y);
        self.possessed = -1;
        if let Some(Some(c)) = self.chars.get_mut(self.player.max(0) as usize).filter(|_| self.player >= 0) {
            let y = wet.map_or(ground, |level| water::cars::out_at(at.y, level));
            c.seat(&mut self.ph, false, Vector::new(at.x, y, at.z), heading);
        }
        if let Some(Some(v)) = self.vehicles.get_mut(slot) {
            v.running = false;
        }
        push_ev(&mut self.ev, [EV_LEAVE, slot as f32, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
        true
    }

    /// At the wheel of `slot` now (in at once, or at the end of getting in: board.rs): its driver, if any, is out of it
    /// by now, and EV_ENTER says whether the engine was left running (a car taken from its driver: no starter then,
    /// src/game/sound.ts) before it runs
    pub(crate) fn take_wheel(&mut self, slot: usize) {
        let mut was = 0.0;
        if let Some(Some(v)) = self.vehicles.get_mut(slot) {
            was = v.running as u32 as f32;
            // (a bicycle has nothing to run; nor has one whose engine is dead or its tank empty: health.rs)
            v.running = v.role != ROLE_BIKE && v.health.can_run();
            v.driver = false;
        }
        self.health_taken(slot, was > 0.0);
        push_ev(&mut self.ev, [EV_ENTER, slot as f32, was, 0.0, 0.0, 0.0, 0.0, 0.0]);
    }

    pub fn vehicle_valid(&self, slot: i32) -> bool {
        slot >= 0 && self.vehicles.get(slot as usize).is_some_and(|v| v.is_some())
    }
    fn veh(&self, slot: i32) -> Option<&Vehicle> {
        if slot < 0 { None } else { self.vehicles.get(slot as usize).and_then(|v| v.as_ref()) }
    }
    /// forward speed, m/s (backwards below zero)
    pub fn vehicle_speed(&self, slot: i32) -> f32 {
        self.veh(slot).map(|v| v.speed).unwrap_or(0.0)
    }
    /// its ground point, in scratch 0 .. 2
    pub fn vehicle_pos(&mut self, slot: i32) -> bool {
        let Some(t) = self.veh(slot).map(|v| self.ph.w.bodies[v.body].translation()) else { return false };
        self.put(t);
        true
    }
    /// its velocity, in scratch 0 .. 2 (m/s)
    pub fn vehicle_velocity(&mut self, slot: i32) -> bool {
        let Some(v) = self.veh(slot).map(|v| self.ph.w.bodies[v.body].linvel()) else { return false };
        self.scratch[0] = v.x as f64;
        self.scratch[1] = v.y as f64;
        self.scratch[2] = v.z as f64;
        true
    }
    /// how it turns and how it sits, for tests: its turn rate about its own forward (roll), up (yaw) and right (pitch)
    /// axes in scratch 0 .. 2 (rad/s), how far its up is from the sky's (scratch 3, rad) and its heading (scratch 4, rad
    /// about up, 0 = east, three's sense)
    pub fn vehicle_motion(&mut self, slot: i32) -> bool {
        let Some(b) = self.veh(slot).map(|v| &self.ph.w.bodies[v.body]) else { return false };
        let (q, w) = (*b.rotation(), b.angvel());
        let (f, u, r) = (q * Vector::X, q * Vector::Y, q * Vector::Z);
        let s = [w.dot(f), w.dot(u), w.dot(r), u.y.clamp(-1.0, 1.0).acos(), (-f.z).atan2(f.x)];
        for (k, x) in s.into_iter().enumerate() {
            self.scratch[k] = x as f64;
        }
        true
    }
    /// on its side or its roof (its up more than about 70 degrees from the sky's), or a bike that has gone over
    pub fn vehicle_upset(&self, slot: i32) -> bool {
        self.veh(slot).is_some_and(|v| v.fallen || (self.ph.w.bodies[v.body].rotation() * Vector::Y).y < 0.35)
    }
    pub fn vehicle_is_bike(&self, slot: i32) -> bool {
        self.veh(slot).is_some_and(|v| astride(v.role))
    }
    pub fn vehicle_lights(&self, slot: i32) -> bool {
        self.veh(slot).is_some_and(|v| v.lights)
    }
    pub fn set_vehicle_lights(&mut self, slot: i32, on: bool) {
        if slot >= 0 {
            if let Some(Some(v)) = self.vehicles.get_mut(slot as usize) {
                v.lights = on;
            }
        }
    }
    pub fn player_char(&self) -> i32 {
        self.player
    }
    /// the player's energy, deep tiredness, sweat and their top's wetness (0 .. 1), the fastest pace they have the
    /// energy for (2 a run, 1 a jog, 0 a walk), the pace asked of them now, and the metres jogged and run since they
    /// were last set: in scratch 0 .. 7 (stamina.rs)
    pub fn stamina(&mut self) {
        let s = &self.stamina;
        self.scratch[..8].copy_from_slice(&[s.energy as f64, s.tired as f64, s.sweat as f64, s.wet as f64, s.level as f64, self.pace as f64, s.jogged as f64, s.ran as f64]);
    }
    /// the same set (a test's): each 0 .. 1, a negative one left as it is
    pub fn stamina_set(&mut self, energy: f32, tired: f32, sweat: f32, wet: f32) {
        self.stamina.set(energy, tired, sweat, wet);
    }
    pub fn char_valid(&self, slot: i32) -> bool {
        slot >= 0 && self.chars.get(slot as usize).is_some_and(|c| c.is_some())
    }
    pub fn char_down(&self, slot: i32) -> bool {
        slot >= 0 && self.chars.get(slot as usize).and_then(|c| c.as_ref()).is_some_and(|c| c.state == State::Down)
    }
    /// its feet (or, down, under its hips), in scratch 0 .. 2
    pub fn char_pos(&mut self, slot: i32) -> bool {
        let Some(c) = (if slot < 0 { None } else { self.chars.get(slot as usize).and_then(|c| c.as_ref()) }) else { return false };
        let p = c.ragdoll.as_ref().map(|r| self.ph.w.bodies[r.bodies[0]].translation() - Vector::new(0.0, 0.9, 0.0)).unwrap_or(c.pos);
        self.put(p);
        true
    }
    /// knocks a person over: an impulse at the chest (N s) and a velocity for the whole body (m/s); a person in a
    /// vehicle is thrown out of it first, from where they sat
    pub fn char_knock(&mut self, slot: i32, ix: f32, iy: f32, iz: f32, vx: f32, vy: f32, vz: f32) {
        if slot >= 0 && slot == self.player && self.boarding() {
            self.board_cancel();
        }
        // (off a craft, from where they are drawn: craft_ride.rs)
        let mut off = None;
        if slot >= 0 && slot == self.player {
            if let Some(s) = self.sailor.take().filter(|s| s.doing != craft_ride::Doing::Walk) {
                off = Some(s.slot);
                self.craft_gone(s.slot);
                if let Some(Some(c)) = self.chars.get_mut(slot as usize) {
                    let (at, h) = (c.root, c.heading);
                    c.seat(&mut self.ph, false, at, h);
                }
            }
        }
        let Some(a) = self.anim.as_ref() else { return };
        if slot < 0 {
            return;
        }
        if slot == self.player && self.possessed >= 0 {
            // thrown from the seat: placed where the vehicle is, a little up
            // (off a bike or a quad: from where they are drawn on it)
            let v = self.vehicles[self.possessed as usize].as_ref().map(|v| (self.ph.w.bodies[v.body].translation() + Vector::new(0.0, 0.9, 0.0), astride(v.role)));
            off = Some(self.possessed as usize);
            self.possessed = -1;
            if let (Some((at, on)), Some(Some(c))) = (v, self.chars.get_mut(slot as usize)) {
                let at = if on { c.root } else { at };
                c.seat(&mut self.ph, false, at, c.heading);
            }
        }
        if let Some(Some(c)) = self.chars.get_mut(slot as usize) {
            c.knock(&mut self.ph, a, Vector::new(ix, iy, iz), Vector::new(vx, vy, vz));
            c.hit_by = -1;
            push_ev(&mut self.ev, [EV_DOWN, slot as f32, -1.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
            if let Some(v) = off { self.toss(v); }
        }
    }

    /// Writes the snapshot of the world as it now is.
    pub fn write(&mut self) {
        let closed = self.closed();
        let o = &mut self.out;
        o[S_TIME] = self.ph.time as f32;
        o[S_OX] = self.ph.ox as f32;
        o[S_OY] = self.ph.oy as f32;
        o[S_CHUNKS] = self.statics.len() as f32;
        o[S_BODIES] = self.ph.w.bodies.len() as f32;
        o[S_COLLIDERS] = self.ph.w.colliders.len() as f32;
        o[S_TURNED] = self.statics.turned as f32;
        o[S_PLAYER] = self.player as f32;
        o[S_ENERGY] = self.stamina.energy;
        o[S_TIRED] = self.stamina.tired;
        [o[S_SWEAT], o[S_WET]] = self.stamina.wetness();
        o[S_PACE] = (self.stamina.level + 4 * self.pace) as f32;
        o[S_SEA] = self.water.wants(self.focus[0], self.focus[1]) as f32;
        o[S_GRIPS..S_GRIPS + 2].copy_from_slice(&closed);
        o[S_FOCUS_X] = self.focus[0] as f32;
        o[S_FOCUS_Z] = self.focus[1] as f32;
        o[S_FOCUS_VX] = self.focus[2] as f32;
        o[S_FOCUS_VZ] = self.focus[3] as f32;
        self.props.write(&self.ph, o);
        Game::lids_write(&self.vehicles, o);
        Game::health_write(&self.vehicles, o);
        // the vehicles
        let mut n = 0;
        for (k, v) in self.vehicles.iter().enumerate() {
            let Some(v) = v else { continue };
            let Some(b) = self.ph.w.bodies.get(v.body) else { continue };
            let r = VEH_OFF + n * VEH_REC;
            let t = b.translation();
            let q = b.rotation();
            o[r..r + 7].copy_from_slice(&[t.x, t.y, t.z, q.x, q.y, q.z, q.w]);
            o[r + 7] = v.model as f32;
            o[r + 8] = (v.brake_lights as u32 | ((v.gear < 0) as u32) << 1 | ((k as i32 == self.possessed) as u32) << 2 | (v.lights as u32) << 3
                | ((v.role == ROLE_MOTO && v.ridden) as u32) << 4 | (v.running as u32) << 5 | (v.driver as u32) << 6) as f32;
            o[r + 9] = v.steer;
            o[r + 10] = v.wheels[0].spin;
            o[r + 11] = v.wheels[v.n.max(1) - 1].spin;
            for w in 0..4 {
                o[r + 12 + w] = v.wheels[w].mount.y - v.wheels[w].drop;
            }
            o[r + 16] = v.speed;
            // (a bicycle's cranks in place of an engine's speed: src/game/draw.ts turns them by it)
            o[r + 17] = if v.role == ROLE_BIKE { v.crank } else { v.rpm };
            o[r + 18] = v.gear as f32;
            o[r + 19] = v.lean;
            o[r + 20] = v.n as f32;
            o[r + 21] = v.role as f32;
            o[r + 22] = k as f32;
            // (a car taken from the street keeps its paint and its taxi's colours: traffic.rs)
            let w = &self.traffic.wreck[k];
            o[r + 23] = if w.on { w.paint } else { 0.0 };
            o[r + 24] = if w.on { w.flags } else { 0.0 };
            // its tyres: how hard each slides, which stand on something and which of those on soft ground (the
            // terrain off the carriageways: surface.rs), and how far into a drift it is (src/game/tyres.ts)
            let mut bits = 0u32;
            for w in 0..v.n {
                let wh = &v.wheels[w];
                o[r + 25 + w] = wh.skid;
                if let Some(g) = wh.ground {
                    bits |= 16 << w;
                    let hf = self.ph.w.colliders.get(g).is_some_and(|c| c.shape().shape_type() == ShapeType::HeightField);
                    if hf && self.surface.soft(wh.point.x as f64 + self.ph.ox, self.ph.oy - wh.point.z as f64) {
                        bits |= 1 << w;
                    }
                }
            }
            for w in v.n..4 {
                o[r + 25 + w] = 0.0;
            }
            o[r + 29] = bits as f32;
            o[r + 30] = v.drift;
            o[r + 31] = v.door;
            // (a craft has none of these: hers in their places, craft_ride.rs)
            if v.boat.is_some() {
                Game::craft_write(v, b.position(), self.sailor.as_ref().filter(|s| s.slot == k && self.rod.w < 0.4), self.whose[k].design, self.rod.shown() && self.sailor.is_some_and(|s| s.slot == k), &mut o[r..r + VEH_REC]);
            }
            n += 1;
        }
        o[S_NVEH] = n as f32;
        // the people
        let mut n = 0;
        if let Some(a) = self.anim.as_ref() {
            for (k, c) in self.chars.iter_mut().enumerate() {
                let Some(c) = c else { continue };
                // (at the wheel only when drawn there: rage.rs seat_people)
                if c.state == State::Seated && !c.shown {
                    continue;
                }
                let r = CHR_OFF + n * CHR_REC;
                c.write(a, &mut o[r..r + CHR_REC]);
                // (a cut is in this snapshot: the page will not blend across it)
                c.cut = false;
                // its slot, and someone of the street's look (traffic.rs)
                let st = &self.traffic.street[k];
                o[r + 8] = k as f32;
                o[r + 9] = if st.on && st.drv { 2.0 } else { st.on as u32 as f32 };
                o[r + 10..r + 20].copy_from_slice(if st.on { &st.look } else { &[0.0; 10] });
                n += 1;
            }
        }
        o[S_NCHR] = n as f32;
        self.rod_write();
        self.hands_write();
        let o = &mut self.out;
        // the ground their shadows fall on, when the page draws them (shade.rs)
        let i = &self.input;
        shade::write(&self.ph, shade::Ask { mode: i[IN_SHADE] as u32, sun: Vector::new(i[IN_SUN_X], i[IN_SUN_Y], i[IN_SUN_Z]) }, &self.models, o);
        // what the player does, and the camera when it follows something
        o[S_MODE] = 0.0;
        o[S_EYES] = (self.cam.eyes_on && self.possessed >= 0) as u32 as f32;
        o[S_VIEW] = self.cam.kind as f32;
        o[S_CUT] = (self.cam.cuts & 0xffff) as f32;
        (o[S_FELT], o[S_SHAKES]) = self.cam_set.told();
        o[S_REDLINE] = self.vehicles.get(self.possessed.max(0) as usize).and_then(|v| v.as_ref()).filter(|v| self.possessed >= 0 && v.boat.is_none() && v.role != ROLE_BIKE).map_or(0.0, |v| v.redline());
        o[S_HELM] = self.vehicles.get(self.possessed.max(0) as usize).and_then(|v| v.as_ref()).filter(|_| self.possessed >= 0).map_or(0.0, |v| v.boat.as_ref().map_or(v.steer, |b| b.rudder()));
        // (on a train the view is the page's: at its desk or by a window of it)
        if self.possessed < 0 && self.player >= 0 && !(self.rides && self.trains.aboard >= 0) {
            if let Some(Some(c)) = self.chars.get(self.player as usize) {
                o[S_MODE] = if c.state == State::Down { 4.0 } else if c.swim.on() { 6.0 } else { 1.0 };
                o[S_BREATH] = c.swim.breath;
                o[S_SPEED] = c.vel.length();
                let (p, q) = (self.cam.pos, self.cam.rot);
                o[S_CAM..S_CAM + 8].copy_from_slice(&[p.x, p.y, p.z, q.x, q.y, q.z, q.w, self.cam.fov]);
            }
        }
        if let Some(Some(v)) = self.vehicles.get(self.possessed.max(0) as usize).filter(|_| self.possessed >= 0) {
            o[S_MODE] = if v.boat.is_some() { 5.0 } else if astride(v.role) { 3.0 } else { 2.0 };
            o[S_SPEED] = v.speed;
            o[S_RPM] = v.rpm;
            o[S_GEAR] = v.gear as f32;
            let (p, q) = (self.cam.pos, self.cam.rot);
            o[S_CAM..S_CAM + 8].copy_from_slice(&[p.x, p.y, p.z, q.x, q.y, q.z, q.w, self.cam.fov]);
        }
    }

    /// Whether the walls and jersey units throw their own box debris when struck (true at first); false while the page
    /// throws a crash's real pieces (`fracture`, src/destruct/pieces.ts)
    pub fn set_wall_debris(&mut self, on: bool) {
        self.wall_debris = on;
    }

    /// The pieces a crash broke off a wall or a jersey unit, loose (their shapes made by the walls job, thrown by the page:
    /// src/destruct/pieces.ts). Each record: its variant (DEBRIS: how the page draws it), mass (kg), middle (city east,
    /// north, up), velocity and spin (three.js axes), its parts' count, then per part its corners' count and corners
    /// (three.js axes from its middle): one body of convex hulls. They lie a while and go, as the debris do.
    pub fn fracture(&mut self, r: &[f32]) {
        let mut o = 0;
        while o + 12 <= r.len() {
            let (variant, kg) = (r[o], r[o + 1]);
            let at = self.ph.to_phys(r[o + 2] as f64, r[o + 3] as f64, r[o + 4] as f64);
            let vel = Vector::new(r[o + 5], r[o + 6], r[o + 7]);
            let spin = Vector::new(r[o + 8], r[o + 9], r[o + 10]);
            let parts = r[o + 11] as usize;
            o += 12;
            let mut shapes = Vec::with_capacity(parts);
            for _ in 0..parts {
                if o >= r.len() {
                    break;
                }
                let n = r[o] as usize;
                o += 1;
                if o + 3 * n > r.len() {
                    break;
                }
                let pts: Vec<Vector> = (0..n).map(|k| Vector::new(r[o + 3 * k], r[o + 3 * k + 1], r[o + 3 * k + 2])).collect();
                o += 3 * n;
                if let Some(sh) = SharedShape::convex_hull(&pts) {
                    shapes.push((Pose::IDENTITY, sh));
                }
            }
            if shapes.is_empty() {
                continue;
            }
            let shape = if shapes.len() == 1 { shapes.pop().map(|p| p.1).unwrap() } else { SharedShape::compound(shapes) };
            // (small pieces are not pushed about by cars: under a wheel they made it jump)
            let meets = if kg < 20.0 { world::G_ALL & !world::G_VEHICLE } else { world::G_ALL };
            self.props.piece(&mut self.ph, shape, at, Rotation::IDENTITY, kg, vel, spin, 10 + DEBRIS as u16, variant, 0.0, 0.0, meets);
        }
    }

    /// A crash's small pieces as boxes (as `debris` throws them): each record its variant (DEBRIS 0 concrete, 1
    /// sandcrete, 2 precast), mass, middle (city east, north, up), velocity and spin (three.js axes), half sizes, its turn
    /// about up (radians)
    pub fn fracture_boxes(&mut self, r: &[f32]) {
        for c in r.chunks_exact(15) {
            let at = self.ph.to_phys(c[2] as f64, c[3] as f64, c[4] as f64);
            let h = [c[11].max(0.01), c[12].max(0.01), c[13].max(0.01)];
            let meets = if c[1] < 20.0 { world::G_ALL & !world::G_VEHICLE } else { world::G_ALL };
            self.props.piece(&mut self.ph, SharedShape::cuboid(h[0], h[1], h[2]), at, Rotation::from_rotation_y(c[14]), c[1],
                Vector::new(c[5], c[6], c[7]), Vector::new(c[8], c[9], c[10]), 10 + DEBRIS as u16, c[0], h[0], h[1] * 1000.0 + h[2], meets);
        }
    }

    /// Drops a box (0) or a ball (1) at a city point (three.js x, y, z).
    pub fn drop_at(&mut self, kind: u8, x: f64, y: f64, z: f64) {
        let at = self.ph.to_phys(x, -z, y);
        self.props.drop(&mut self.ph, kind, at);
    }

    /// The height of the collision world under a physics point (a ray down from 500 m), if anything is there.
    fn ground_at(&self, x: f32, z: f32) -> Option<f32> {
        use rapier3d::prelude::*;
        let ray = Ray::new(Vector::new(x, 500.0, z), Vector::new(0.0, -1.0, 0.0));
        self.ph.w.cast_ray(&ray, 1000.0, true, QueryFilter::default()).map(|(_, t)| 500.0 - t)
    }

    /// the ground's height under a city point (three.js x, z), NaN where no collision is loaded
    pub fn ground(&self, x: f64, z: f64) -> f32 {
        let at = self.ph.to_phys(x, -z, 0.0);
        self.ground_at(at.x, at.z).unwrap_or(f32::NAN)
    }
    /// the floor just under a place (three.js x, y, z): within `down` m of it, from half a metre over it, so a floor
    /// under a roof is found where `ground` finds the roof; NaN where there is none
    pub fn floor_under(&self, x: f64, y: f64, z: f64, down: f32) -> f32 {
        use rapier3d::prelude::*;
        let at = self.ph.to_phys(x, -z, y);
        // (what stands still only: not the one being put there)
        let ray = Ray::new(Vector::new(at.x, at.y + 0.5, at.z), -Vector::Y);
        self.ph.w.cast_ray(&ray, down + 0.5, true, QueryFilter::only_fixed()).map_or(f32::NAN, |(_, t)| y as f32 + 0.5 - t)
    }

    // ---- the collision world, a chunk at a time (src/gen/collide.ts)

    pub fn chunk_begin(&mut self, key: u32, cx: f64, cy: f64, fresh: bool) {
        self.statics.begin(&mut self.ph, key, cx, cy, fresh);
        self.part = (key, cx, cy);
    }
    pub fn chunk_heightfield(&mut self, nx: u32, nz: u32, cell: f32, e0: f32, n0: f32, h: &[f32]) {
        self.statics.heightfield(&mut self.ph, nx as usize, nz as usize, cell, e0, n0, h);
        let (key, cx, cy) = self.part;
        self.surface.ground(key, cx, cy);
    }
    pub fn chunk_mesh(&mut self, kind: u32, v: &[f32], idx: &[u32]) {
        self.statics.mesh(&mut self.ph, kind, v, idx, None);
    }
    /// a compound walls mesh with each triangle's wall material (src/gen/walls.ts WALL_MAT; 255 a gate): blows into it
    /// crack, hole or break through the wall by its material (wall_hit)
    pub fn chunk_walls(&mut self, v: &[f32], idx: &[u32], mats: &[u8]) {
        self.statics.mesh(&mut self.ph, statics::MESH_PROP, v, idx, Some(mats));
    }
    pub fn chunk_prims(&mut self, r: &[f32]) {
        self.statics.prims(&mut self.ph, r);
    }
    pub fn chunk_roads(&mut self, r: &[f32]) {
        self.statics.roads(r);
        // (and where the ground is not soft: surface.rs)
        let (key, cx, cy) = self.part;
        self.surface.roads(key, cx, cy, r);
    }
    /// the ground part's heightfield triangles over open drains taken out (statics.rs cut)
    pub fn chunk_cut(&mut self, cells: &[u32]) {
        self.statics.cut(&mut self.ph, cells);
    }
    pub fn chunk_end(&mut self) {
        self.statics.end(&mut self.ph);
    }
    /// a chunk part's walls taken out, the rest of it kept (then chunk_begin(key, .., false), chunk_walls, chunk_end put
    /// them back as they are now: a crash's fracture, src/destruct/pieces.ts)
    pub fn chunk_walls_clear(&mut self, key: u32) {
        self.statics.walls_clear(&mut self.ph, key);
    }
    pub fn chunk_remove(&mut self, key: u32) {
        self.statics.remove(&mut self.ph, key);
        self.surface.remove(key);
    }
    pub fn chunk_has(&self, key: u32) -> bool {
        self.statics.has(key)
    }
    /// the chunk keys held
    pub fn chunk_keys(&self) -> Vec<u32> {
        let mut v = Vec::new();
        self.statics.keys(&mut v);
        v
    }
}

impl Default for Game {
    fn default() -> Self {
        Self::new()
    }
}
