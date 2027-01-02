// The game worker's two blocks of numbers, shared with TypeScript (src/game/shared.ts, keep in step): the input the
// page writes each frame, and the snapshot this crate writes after each step, which the page draws from. Physics
// coordinates are three.js's (x east, y up, z south) less the origin in the snapshot's header (east, north), which
// moves in whole 256 m steps as the player travels, so f32 stays sub-millimetre across the 40 km city.

/// input: floats
pub const IN_LEN: usize = 32;
pub const IN_MOVE_X: usize = 0; // strafe, right +
pub const IN_MOVE_Y: usize = 1; // forward +
pub const IN_LOOK_X: usize = 2; // radians since the last frame (yaw, right +)
pub const IN_LOOK_Y: usize = 3; // radians since the last frame (pitch, up +)
pub const IN_THROTTLE: usize = 4; // 0..1
pub const IN_BRAKE: usize = 5; // 0..1
pub const IN_STEER: usize = 6; // -1..1, right +
pub const IN_HANDBRAKE: usize = 7; // 0..1
pub const IN_HELD: usize = 8; // buttons held (bits, below)
pub const IN_PRESSED: usize = 9; // buttons pressed since the last frame (bits)
pub const IN_ZOOM: usize = 10; // wheel steps since the last frame
pub const IN_CAM_X: usize = 11; // the free camera's place and heading when the game starts (three.js, absolute)
pub const IN_CAM_Y: usize = 12;
pub const IN_CAM_Z: usize = 13;
pub const IN_CAM_YAW: usize = 14;
pub const IN_CAM_DX: usize = 15; // where the free camera looks (unit vector, three.js axes)
pub const IN_CAM_DY: usize = 16;
pub const IN_CAM_DZ: usize = 17;
// (18 is the page's own: night)
pub const IN_SHADE: usize = 19; // the ground under the things' shadows wanted: 0 no, 1 under each, 2 along its shadow too (shade.rs)
pub const IN_SUN_X: usize = 20; // the way to the sun (unit vector, three.js axes)
pub const IN_SUN_Y: usize = 21;
pub const IN_SUN_Z: usize = 22;
pub const IN_HANDS: usize = 23; // the hands' own buttons held, and pressed since the last frame (bits: hands.rs H_)
pub const IN_HANDS_PRESSED: usize = 24;
pub const IN_RAIN: usize = 25; // how hard it rains (0 .. 1): health.rs

pub const B_JUMP: u32 = 1;
pub const B_USE: u32 = 2;
pub const B_HORN: u32 = 4;
pub const B_LIGHTS: u32 = 8;
pub const B_CAMERA: u32 = 16;
pub const B_RESET: u32 = 32;
pub const B_SPRINT: u32 = 64;
pub const B_CROUCH: u32 = 128;
pub const B_DROP: u32 = 256;
pub const B_SHOVE: u32 = 512;
pub const B_SPAWN_CAR: u32 = 1024; // (dev) a car where the camera looks, and the player at its wheel
pub const B_SPAWN_BIKE: u32 = 2048; // (dev) an okada
pub const B_SPAWN_FOOT: u32 = 4096; // (dev) the player on foot where the camera looks
pub const B_WALK: u32 = 16384; // on foot, a walk (Ctrl or Cmd held; 8192 is the page's own: the player's road rage)

pub const B_CAST: u32 = 1 << 20; // the rod: held winds up, let go casts; held reels (rod.rs)
pub const B_ROD: u32 = 1 << 21; // the rod taken out, put away
pub const B_LID: u32 = 1 << 22; // on foot, the bonnet or the boot one stands before (lids.rs)

/// snapshot: floats
pub const SNAP_LEN: usize = 5488;
pub const S_TIME: usize = 0; // simulation seconds
pub const S_OX: usize = 1; // origin, east (m)
pub const S_OY: usize = 2; // origin, north (m)
pub const S_MODE: usize = 3; // 0 nothing, 1 on foot, 2 driving, 3 riding, 4 down (a ragdoll), 5 at a craft's helm or with her paddle, 6 in the water (swimming, under it, diving in, holding on, climbing out)
pub const S_CAM: usize = 4; // camera: x, y, z, quaternion x, y, z, w, vertical fov (degrees)
pub const S_SPEED: usize = 12; // m/s of what the player controls
pub const S_RPM: usize = 13;
pub const S_GEAR: usize = 14;
pub const S_NVEH: usize = 15;
pub const S_NCHR: usize = 16;
pub const S_NBOX: usize = 17;
pub const S_NEV: usize = 18;
pub const S_CHUNKS: usize = 19; // collision chunks held
pub const S_BODIES: usize = 20;
pub const S_COLLIDERS: usize = 21;
pub const S_FOCUS_X: usize = 22; // where the collision world is wanted (three.js x, z), and the player's velocity
pub const S_FOCUS_Z: usize = 23;
pub const S_FOCUS_VX: usize = 24;
pub const S_FOCUS_VZ: usize = 25;
pub const S_STEP_MS: usize = 26; // written by the worker: ms a step (moving average)
pub const S_WANT: usize = 27; // written by the worker: collision chunks wanted
pub const S_APPLY_MS: usize = 28; // written by the worker: ms to put a collision part into the world, and the longest
pub const S_APPLY_MAX: usize = 29;
pub const S_TRAFFIC: usize = 30; // written by the worker: the street's colliders in use (traffic.rs traffic_counts)
pub const S_TURNED: usize = 31; // ground triangles turned to face up since the start (statics.rs orient_up)
pub const S_PLAYER: usize = 32; // the player's person slot (a person record's slot, at its 8th float), -1 for none
pub const S_ENERGY: usize = 33; // the player's energy, deep tiredness, sweat on the skin and the top's wetness (0 .. 1: stamina.rs)
pub const S_TIRED: usize = 34;
pub const S_SWEAT: usize = 35;
pub const S_WET: usize = 36;
pub const S_SEA: usize = 38; // what of the sea the page is to tell (water.rs wants): 0 nothing, 1 it, 2 the wash too
pub const S_BREATH: usize = 39; // the breath the player has left (0 .. 1: character/swim.rs)
pub const S_PACE: usize = 37; // the fastest pace they have the energy for (2 a run, 1 a jog, 0 a walk) + 4 x the pace asked now
pub const S_GRIPS: usize = 40; // how closed the player's left hand is, and their right (0 open .. 1 round what it holds: grip.rs; 2 a fist with nothing in it: hands.rs closed), two
pub const S_EYES: usize = 42; // 1: the camera is at the driver's own eyes (camera.rs)
pub const S_REDLINE: usize = 43; // the redline of what the player drives (rpm; 0: it has no engine with one), for its instruments
pub const S_HELM: usize = 44; // how far what steers it is over (rad, right +): the front wheels, a boat's rudder or screw (her wheel turns many times that)
pub const S_VIEW: usize = 45; // the view the player has asked for at the wheel: 0 from behind, 1 the driver's own eyes, 2 the cinematic one (the camera button goes eyes, behind, cinematic)
pub const S_CUT: usize = 46; // counts the camera's cuts: between two steps with different ones nothing is drawn in between
pub const S_FELT: usize = 47; // how hard the player, or what they are in, was just knocked (0 .. 1, held a twentieth of a second: camera_set.rs)
pub const S_SHAKES: usize = 48; // how much the area they are in shakes the camera (0 .. 1)

pub const VEH_OFF: usize = 64;
pub const VEH_REC: usize = 32;
pub const VEH_CAP: usize = 16;
/// a craft's (vehicle.rs ROLE_BOAT, no wheels) numbers in the places of a car's wheels, tyres and door: how hard her engine pushes (-1 .. 1), how
/// much of her weight her speed carries, how much of her skin is wet (of what is at rest), the slam of late (g), the water in her (m3); which
/// design; her paddle: its top (her axes: x ahead, y up, z right) and the x and z of the way from there to its blade; where the water stands
/// against her (boat.rs `line`). Among her flags: her screw is in the water, the paddle is in somebody's hands
pub const BT_ENGINE: usize = 10;
pub const BT_BENDS: usize = 11;
pub const BT_PLANE: usize = 12;
pub const BT_SKIN: usize = 13;
pub const BT_SLAM: usize = 14;
pub const BT_WATER: usize = 15;
pub const BT_LEVEL: usize = 19;
pub const BT_DESIGN: usize = 23;
pub const BT_ALONG: usize = 24;
pub const BT_PADDLE: usize = 25;
pub const BT_PADDLE_Z: usize = 30;
pub const BT_ACROSS: usize = 31;
pub const BT_SCREW: u32 = 128;
pub const BT_HELD: u32 = 256;
/// (her rod is in somebody's hands, and not in her)
pub const BT_LENT: u32 = 512;
pub const CHR_OFF: usize = VEH_OFF + VEH_REC * VEH_CAP; // 576
/// root (3), yaw, variant, skeleton, state, cut, its slot, 1 when it is someone of the street's (traffic.rs) and then their
/// look (look, height, the four cloth colours, skin, face, footwear, build), then the shader's rows (anim.rs)
pub const CHR_HEAD: usize = 20;
pub const CHR_REC: usize = CHR_HEAD + crate::anim::ROWS;
pub const CHR_CAP: usize = 8;
pub const BOX_OFF: usize = CHR_OFF + CHR_REC * CHR_CAP; // 3040
pub const BOX_REC: usize = 12; // place, turn (x, y, z, w), kind (0 box, 1 ball), size (half extents or radius), spare
pub const BOX_CAP: usize = 128;
pub const EV_OFF: usize = BOX_OFF + BOX_REC * BOX_CAP; // 4576
pub const EV_REC: usize = 8; // kind, then what the kind says
pub const EV_CAP: usize = 16;

/// the ground each thing's shadow falls on (shade.rs), by the order of the records above: the vehicles, the people, the
/// first SHADE_LOADS head loads lying loose. Heights under it, half way along its shadow and at
/// the end, the ground's slope across the shadow; the shadow's way (x, z), how far the end is, the slope along it; 1
/// where there is ground
pub const SHADE_OFF: usize = EV_OFF + EV_REC * EV_CAP; // 4704
pub const SHADE_REC: usize = 9;
pub const SHADE_LOADS: usize = 8;
pub const SHADE_CAP: usize = VEH_CAP + CHR_CAP + SHADE_LOADS;

const _: () = assert!(SHADE_OFF + SHADE_REC * SHADE_CAP <= ROD_OFF);

/// The fishing rod in the player's hands (rod.rs): what is done with it (its Doing; 0: none is out); its place and turn (x, y, z, w: x along it to
/// the tip, y away from the reel), how its tip is bent (up, aside: accra_sea craft_table rod_at), its crank's turn; the line's end and how much
/// slack there is to it (m), how far it is wound up (0 .. 1), the pull (1: it breaks), the line out (m); then the fish on it: its kind (the page's
/// number, -1: none), length (m), its mouth, its turn (x ahead), its tail's place in a beat, how wide it beats, how it bends, how hard it goes, what
/// it has left (0 .. 1)
pub const ROD_OFF: usize = 4992;
pub const ROD_REC: usize = 32;
const _: () = assert!(ROD_OFF + ROD_REC <= HELD_OFF);

/// What is in the player's hands (hands.rs): which thing (0 nothing), which is to be, how far it is out (0 .. 1); its place and turn (x, y, z, w: x along
/// it to the muzzle, the bat's end or the phone's right, y up, or to the phone's top); aiming (0 .. 1), the rounds in it and how many it holds, how wide a
/// shot may go (rad), how far through loading it is (0: not), its slide back; the phone looked at, held or at the ear, in the right hand, the left or both,
/// its glass pressed; how hurt the player is (1: down) and how far they cover up; the magazine in the left hand (1, its place and turn)
pub const HELD_OFF: usize = 5024;
pub const HELD_REC: usize = 32;
pub const H_ITEM: usize = 0;
pub const H_WANT: usize = 1;
pub const H_OUT: usize = 2;
pub const H_AT: usize = 3;
pub const H_AIM: usize = 10;
pub const H_ROUNDS: usize = 11;
pub const H_HOLDS: usize = 12;
pub const H_WIDE: usize = 13;
pub const H_LOADS: usize = 14;
pub const H_SLIDE: usize = 15;
pub const H_MODE: usize = 16;
pub const H_WHICH: usize = 17;
pub const H_PRESS: usize = 18;
pub const H_HURT: usize = 19;
pub const H_COVERS: usize = 20;
pub const H_MAG: usize = 21;
const _: () = assert!(HELD_OFF + HELD_REC <= LIDS_OFF && H_MAG + 8 <= HELD_REC);

/// each vehicle's lids, by its slot (lids.rs): how far its bonnet is open, and its boot (0 .. 1); its mirrors gone (1 left, 2 right)
pub const LIDS_OFF: usize = 5056;
const _: () = assert!(LIDS_OFF + 3 * VEH_CAP <= HEALTH_OFF);

/// each vehicle's condition, by its slot (health.rs; docs/game/vehicle-life.md says what each number means and who reads it)
pub const HEALTH_OFF: usize = 5104;
pub const HEALTH_REC: usize = 24;
pub const HL_BODY: usize = 0; // 1 whole .. 0 a wreck
pub const HL_ENGINE: usize = 1; // 1 whole .. 0 dead
pub const HL_FUEL: usize = 2; // 0 .. 1 of its tank
pub const HL_TANK: usize = 3; // litres its tank holds (0: it burns none)
pub const HL_FIRE: usize = 4; // 0 none .. 1
pub const HL_BURNT: usize = 5; // 0 .. 1: paint gone, soot
pub const HL_SMOKE: usize = 6; // 0 none .. 1 from its engine
pub const HL_ALARM: usize = 7; // seconds its alarm has left
pub const HL_WHEELS: usize = 8; // three bits a wheel: 1 flat, 2 bent, 4 gone
pub const HL_OFF: usize = 9; // lids gone: 1 the bonnet, 2 the boot
pub const HL_DIRT: usize = 10; // 0 clean .. 1
pub const HL_MUD: usize = 11; // 0 .. 1 of that dirt is wet earth
pub const HL_AGE: usize = 12; // 0 new .. 1 worn out
pub const HL_RUST: usize = 13; // 0 .. 1
pub const HL_PAINT: usize = 14; // its respray, packed as V.paint is (0: as it came)
pub const HL_FINISH: usize = 15; // 0 as it came, 1 solid, 2 metallic, 3 pearl, 4 matt
pub const HL_FUMES: usize = 16; // 0 none .. 1 smoke at its exhaust
pub const HL_FUSE: usize = 17; // seconds to its explosion, -1 none
pub const HL_BEND: usize = 18; // four wheels: how far each leans out of true (rad, out +)
pub const HL_GRIND: usize = 22; // 0 .. 1: bare metal on the road, now
pub const HL_KM: usize = 23; // driven since it was taken (km)
const _: () = assert!(HEALTH_OFF + HEALTH_REC * VEH_CAP <= SNAP_LEN);
