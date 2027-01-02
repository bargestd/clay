// The physics' numbers that matter, tunable while the game runs (Kobina, 26 Oct 2026: "let's build playgrounds for
// testing the human to human rage and crash impacts. with toggle values setters and slider to control every physics
// variable that matters"): one table, each number with its group, a name, its unit, its default (what the game plays
// with: the constants it had), the range a slider gives it, its step and what it does. The editor's Playground window
// (src/editor/ui/Playground.tsx) draws its sliders and switches from `tune_info`; a value set there is read by the
// physics on its next step, or (marked "at spawn") by what is made next.
//
// The values live in a static table of atomics, initialised with the defaults at build time, so code that never sees
// the game (the native examples) reads the defaults too. A read is a plain load in wasm (one thread, relaxed order).
//
// Cost: a load per use (a few dozen a vehicle or a person a step); nothing allocated; `tune_info` builds its JSON once
// a session, when the window asks.
use std::sync::atomic::{AtomicU32, Ordering::Relaxed};
use wasm_bindgen::prelude::*;

/// one number: its key (stable, for presets), group, name, unit, default, range, step, when it takes effect (0 at
/// once, 1 for what is spawned next), a switch (0 or 1) or not, and what it does
pub struct Def {
    pub key: &'static str,
    pub group: &'static str,
    pub label: &'static str,
    pub unit: &'static str,
    pub def: f32,
    pub min: f32,
    pub max: f32,
    pub step: f32,
    pub spawn: bool,
    pub switch: bool,
    pub doc: &'static str,
}

macro_rules! tunables {
    ($( $id:ident = $group:literal, $key:literal, $label:literal, $unit:literal, $def:expr, [$min:expr, $max:expr, $step:expr] $(, $flag:ident)?; $doc:literal )*) => {
        /// the tunables, in the table's order
        #[derive(Clone, Copy, Debug)]
        #[repr(usize)]
        #[allow(non_camel_case_types)]
        pub enum T { $($id),* }
        pub const DEFS: &[Def] = &[ $( Def { key: $key, group: $group, label: $label, unit: $unit, def: $def, min: $min, max: $max, step: $step,
            spawn: tunables!(@spawn $($flag)?), switch: tunables!(@switch $($flag)?), doc: $doc } ),* ];
    };
    (@spawn spawn) => { true };
    (@spawn switch) => { false };
    (@spawn) => { false };
    (@switch switch) => { true };
    (@switch spawn) => { false };
    (@switch) => { false };
}

tunables! {
    // ---- vehicles (vehicle.rs)
    Power = "Vehicles", "veh.power", "Engine power", "x", 1.0, [0.2, 3.0, 0.05]; "The engines' torque, as a share of each role's own (a sedan's is a Corolla's)."
    ThrottleOn = "Vehicles", "veh.throttleOn", "Throttle down", "/s", 3.0, [0.5, 30.0, 0.5]; "How fast the throttle pedal follows W: full in 1/this seconds."
    ThrottleOff = "Vehicles", "veh.throttleOff", "Throttle up", "/s", 8.0, [0.5, 30.0, 0.5]; "How fast the throttle pedal comes up when W is let go."
    BrakeG = "Vehicles", "veh.brakeG", "Brakes", "g", 1.25, [0.2, 1.6, 0.05]; "The cars' brakes at full pedal, as a share of the vehicle's weight (1.25 g, a sports car's, so a stop from 100 km/h can take 2.5 s: Kobina, 5 Nov 2026; it was 0.95, a road car's emergency stop). Motorbikes and bicycles keep 0.95."
    BrakeOn = "Vehicles", "veh.brakeOn", "Brake down", "/s", 3.3, [0.5, 30.0, 0.1]; "How fast the brakes come on with S (or the handbrake): full in 1/this seconds (Kobina, 5 Nov 2026: 0.33 of them every 100 ms, full in 0.3 s; it was 8, full in 0.125 s). A stop still takes veh.stopTime: the brakes make up for coming on slower."
    BrakeOff = "Vehicles", "veh.brakeOff", "Brake up", "/s", 8.0, [0.5, 30.0, 0.5]; "How fast the brake pedal comes up."
    Coast = "Vehicles", "veh.coast", "Engine braking", "m/s2", 0.85, [0.0, 3.0, 0.05]; "Off the throttle in gear, how hard the engine and gearbox hold the car back at idle's revs."
    CoastRevs = "Vehicles", "veh.coastRevs", "Engine braking, revs", "m/s2", 0.6, [0.0, 3.0, 0.05]; "More of it at the redline's revs."
    Roll = "Vehicles", "veh.roll", "Rolling resistance", "", 0.012, [0.0, 0.06, 0.002]; "The tyres' rolling resistance, as a share of each one's load."
    Drag = "Vehicles", "veh.drag", "Air drag", "x", 1.0, [0.0, 3.0, 0.05]; "The air's drag, as a share of each role's own."
    Grip = "Vehicles", "veh.grip", "Tyre grip", "mu", 1.05, [0.3, 2.0, 0.05]; "The tyres' friction on what they stand on (1.05: dry asphalt)."
    SteerRate = "Vehicles", "veh.steerRate", "Steering speed", "rad/s", 2.5, [0.5, 10.0, 0.1]; "How fast the wheel turns towards what is asked (back to the middle a little faster)."
    SteerLock = "Vehicles", "veh.steerLock", "Steering lock", "x", 1.0, [0.3, 2.0, 0.05]; "The steering's lock, as a share of each role's own."
    SuspHz = "Vehicles", "veh.suspHz", "Suspension stiffness", "Hz", 1.6, [0.6, 4.0, 0.1]; "The springs' natural frequency (a road car: 1.2 to 1.8 Hz; the okada's is a quarter more)."
    SuspDamp = "Vehicles", "veh.suspDamp", "Suspension damping", "of critical", 0.35, [0.05, 1.5, 0.05]; "The dampers, as a share of critical damping."
    AntiRoll = "Vehicles", "veh.antiRoll", "Anti-roll bars", "x spring", 0.6, [0.0, 2.0, 0.05]; "The anti-roll bars' rate, as a share of the springs'."
    Mass = "Vehicles", "veh.mass", "Mass", "x", 1.0, [0.3, 3.0, 0.05], spawn; "Each role's mass, as a share of its own (a sedan 1,300 kg). For vehicles spawned after."
    DriftOn = "Vehicles", "veh.driftOn", "Drift", "", 1.0, [0.0, 1.0, 1.0], switch; "The drift's key (below) held with the wheel turned at speed is a drift (the rear lets go), held under about 45 degrees of slide."
    DriftKey = "Vehicles", "veh.driftKey", "Drift's key", "", 1.0, [0.0, 2.0, 1.0]; "Which key with the wheel turned starts a drift: 0 the handbrake (Space), 1 S (Kobina's choice, 5 Nov 2026: braking into a bend above veh.driftSpeed lets the tail go), 2 either. The handbrake that is not the drift's key is the brakes."
    DriftSpeed = "Vehicles", "veh.driftSpeed", "Drift from", "m/s", 10.0, [2.0, 30.0, 0.5]; "The speed a drift can start above."
    DriftBrake = "Vehicles", "veh.driftBrake", "Brakes lost in a drift", "", 0.67, [0.0, 1.0, 0.01]; "How much of the brakes a drift takes away."
    DriftGrip = "Vehicles", "veh.driftGrip", "Rear grip lost in a drift", "", 0.55, [0.0, 1.0, 0.01]; "How much of the rear tyres' side grip a drift takes away."
    StopTime = "Vehicles", "veh.stopTime", "Stop from 100 km/h in", "s", 2.5, [0.5, 10.0, 0.1]; "S held going forwards (W going backwards), or the handbrake that is not the drift's key: from 100 km/h to a stop in this long, from slower in proportion (50 km/h in half of it, never under half a second), pressed harder the longer it is held (veh.brakeBite, veh.brakeCurve), as far as the brakes (veh.brakeG) and the tyres allow."
    BrakeBite = "Vehicles", "veh.brakeBite", "Brakes at the first touch", "", 0.3, [0.05, 1.0, 0.05]; "S held, the brakes press harder the longer it is held, as a foot on a pedal: this is how hard they are at the first touch, a share of how hard they end the stop (1: the same all the way, an even stop). A tap of S only slows the car a little."
    BrakeCurve = "Vehicles", "veh.brakeCurve", "How the press grows", "", 1.0, [0.5, 3.0, 0.1]; "How the brakes' press grows while S is held: 1 a steady rise over the stop, 2 slow at first and quicker at the end, 0.5 quick at first."
    BrakeGrip = "Vehicles", "veh.brakeGrip", "Grip under the brakes", "x", 1.3, [1.0, 2.0, 0.05]; "A car's tyres under the brakes hold this much more along the road than their grip (veh.grip): a stop from 100 km/h in 2.5 s asks 1.13 g, more than dry asphalt's 1.05 gives, while bends keep their grip."
    Traction = "Vehicles", "veh.traction", "Traction control", "", 1.0, [0.0, 1.0, 1.0], switch; "The engine's push on a driven wheel is never more than its tyre grips once it corners, so pulling away or out of a bend spins no wheel and marks no road (soft ground is marked whatever the tyre does)."
    Abs = "Vehicles", "veh.abs", "ABS", "", 1.0, [0.0, 1.0, 1.0], switch; "The brakes never lock a wheel: each brakes with at most nine tenths of what its tyre grips, so a car braked hard stays straight and still steers."
    ShiftDip = "Vehicles", "veh.shiftDip", "Push through a gear change", "", 0.45, [0.0, 1.0, 0.05]; "How much of the engine's push an automatic keeps while it changes gear (eased down and back up over the change; 0: none, a jolt each change)."
    SkidSlip = "Vehicles", "veh.skidSlip", "Tyres slide past", "deg", 26.0, [5.0, 60.0, 1.0]; "A tyre slides (marks a road, smokes, screeches) only once it goes sideways past this slip angle, a drift's or a spin's; cornering hard, even at full lock, stays under it. Locked or spinning wheels slide too. Soft ground marks whatever the tyre does."
    HitSpin = "Vehicles", "veh.hitSpin", "Spin from a hit", "", 0.35, [0.0, 1.0, 0.05]; "Of the turn about up that a crash into a car or the world gives a vehicle, the share it keeps (1: all the solver gives, which spun cars round at 50 km/h)."
    HitTip = "Vehicles", "veh.hitTip", "Tip from a hit", "", 0.2, [0.0, 1.0, 0.05]; "Of the roll and pitch a crash gives, the share kept (1: all of it; cars rose onto each other and went over)."
    HitLift = "Vehicles", "veh.hitLift", "Lift from a hit", "", 0.3, [0.0, 1.0, 0.05]; "Of the upward speed a crash gives, the share kept."
    BoardClips = "Vehicles", "veh.boardClips", "Get in and out by clips", "", 1.0, [0.0, 1.0, 1.0], switch; "Into the driver's seat and out by Mixamo's Entering Car and Exiting Car, the door and all (off: posed and reached)."
    BoardRate = "Vehicles", "veh.boardRate", "Getting in and out speed", "x", 1.25, [0.5, 3.0, 0.05]; "How fast those clips play (at 1: 5.5 s in, 5.8 s out)."
    JackHow = "Vehicles", "veh.jackHow", "A taken car's driver", "", 0.0, [0.0, 3.0, 1.0]; "How the driver of a car the player takes comes out once its door is open: 0 at random (gets out and runs 3 in 10, pulled out 4, thrown down 3), 1 gets out and runs, 2 pulled out, 3 thrown down."
    BikePower = "Vehicles", "bike.power", "A bicycle rider's pedalling", "W", 420.0, [100.0, 1200.0, 10.0]; "The power the player pedals a bicycle with, W held (about 33 km/h on the flat at 420 W; Shift: half again, a sprint)."
    BikePush = "Vehicles", "bike.push", "A bicycle's push from standing", "N", 260.0, [80.0, 600.0, 10.0]; "The most a rider's legs push it along with at walking pace (0 to 15 km/h in about 2 s at 260 N)."
    RiderThrow = "Vehicles", "veh.riderThrow", "Okada riders thrown off", "", 1.0, [0.0, 1.0, 1.0], switch; "A hard hit throws a street okada's rider off it as a ragdoll, and the bike falls."
    // ---- people on foot (character.rs, lib.rs)
    Walk = "On foot", "foot.walk", "Walking pace", "m/s", 1.4, [0.5, 3.0, 0.05]; "The player's pace with Ctrl or Cmd held (Kobina, 18 Nov 2026; the walk clip's own is 1.38), and when too tired to jog."
    Jog = "On foot", "foot.jog", "Jogging pace", "m/s", 2.9, [1.0, 6.0, 0.1]; "The player's pace with a direction held (it was the only pace but the sprint, under foot.walk), and with Shift held when too tired to run."
    Sprint = "On foot", "foot.sprint", "Running pace", "m/s", 5.2, [1.0, 10.0, 0.1]; "The player's pace with Shift held."
    StepOn = "On foot", "foot.stepOn", "Step up kerbs", "", 1.0, [0.0, 1.0, 1.0], switch; "Stopped against a kerb or a step, the person is lifted onto it."
    Step = "On foot", "foot.step", "Highest step", "m", 0.27, [0.05, 1.0, 0.01]; "The highest kerb or step walked up without a thought (higher takes a jump: Space)."
    FootIk = "On foot", "foot.ik", "Feet on the ground", "", 1.0, [0.0, 1.0, 1.0], switch; "Moving, each foot is put on the ground under it (a kerb, a step, a slope) and the hips go with the foot that carries the weight: a kerb is stepped up, not hopped."
    StepRise = "On foot", "foot.stepRise", "Step's rise", "m", 0.35, [0.05, 1.5, 0.05]; "Over how far along the ground the hips rise or drop a step's height (shorter: quicker)."
    ClimbMax = "On foot", "foot.climbMax", "Steepest slope", "deg", 50.0, [10.0, 80.0, 1.0]; "The steepest slope a person can go up at all."
    SlopeSlow = "On foot", "foot.slopeSlow", "Uphill slowing", "", 1.2, [0.0, 4.0, 0.05]; "Uphill a person goes at 1 - this x the slope's grade of the pace (at least a quarter)."
    ScrambleOn = "On foot", "foot.scrambleOn", "Hands on steep slopes", "", 1.0, [0.0, 1.0, 1.0], switch; "Up a slope steeper than the angle below, on hands and feet."
    Scramble = "On foot", "foot.scramble", "Hands from", "deg", 27.0, [5.0, 60.0, 1.0]; "How steep a slope must be for the hands to come down."
    ScrambleV = "On foot", "foot.scrambleV", "Scrambling pace", "m/s", 0.9, [0.1, 3.0, 0.05]; "How fast up a slope on hands and feet."
    CrawlV = "On foot", "foot.crawlV", "Crawling pace", "m/s", 0.5, [0.1, 2.0, 0.05]; "How fast on hands and knees (Z)."
    SwimCalm = "Swimming", "swim.calm", "Swimming pace", "m/s", 1.05, [0.3, 3.0, 0.05]; "The breaststroke's pace, a direction held in the water (Ctrl or Cmd: swim.slow; Shift: swim.fast)."
    SwimSlow = "Swimming", "swim.slow", "Slow swimming pace", "m/s", 0.6, [0.2, 2.0, 0.05]; "The breaststroke with Ctrl or Cmd held."
    SwimFast = "Swimming", "swim.fast", "Fast swimming pace", "m/s", 1.9, [0.5, 6.0, 0.05]; "The crawl's pace, Shift held (a good swimmer's; a racer's is 2.2)."
    SwimUnder = "Swimming", "swim.under", "Pace under water", "x", 1.15, [0.5, 3.0, 0.05]; "How much of those paces they have under the water."
    SwimBreath = "Swimming", "swim.breath", "Breath", "s", 45.0, [5.0, 300.0, 5.0]; "How long a breath lasts swimming calmly under water (less swimming fast, more standing still); then they come up by themselves."
    SwimCalmFor = "Swimming", "swim.calmFor", "Calm swim lasts", "s", 480.0, [10.0, 3600.0, 10.0]; "How long the breaststroke can be kept up from fresh."
    SwimFastFor = "Swimming", "swim.fastFor", "Fast swim lasts", "s", 75.0, [5.0, 900.0, 5.0]; "How long the crawl can be kept up from fresh."
    WadePace = "Swimming", "wade.pace", "Wading pace", "x", 1.0, [0.3, 3.0, 0.05]; "How fast one walks through water, as a share of what its depth lets a person (2.3 m/s at the knees, 1.15 at the waist)."
    CarSinks = "Swimming", "car.sinks", "A car floats for", "s", 50.0, [5.0, 600.0, 5.0]; "How long a closed car driven into deep water stays up before it goes down by the nose (an open door: a few seconds)."
    WadeKnock = "Swimming", "wade.knock", "A breaker knocks over from", "", 5.0, [0.5, 50.0, 0.5]; "White water this strong (its speed past the legs squared, times its depth) knocks someone over; one who faces it takes 1.6 times as much."
    JumpV = "On foot", "foot.jumpV", "Jump", "m/s", 3.7, [0.0, 10.0, 0.1]; "How fast the feet leave the ground (3.7 m/s: 0.7 m up)."
    ClimbWall = "On foot", "foot.climbWall", "Highest wall climbed", "m", 3.5, [1.2, 6.5, 0.1]; "The highest wall a person gets up (Space at it): over 2.55 m they scale it, below that they hang and pull up (a compound wall is 2 to 3 m; a blank 5 m one has no holds)."
    FallPose = "On foot", "foot.fallPose", "Falling pose from", "m/s", 3.2, [0.0, 10.0, 0.1]; "Off the ground without a jump, the falling clip only once falling this fast (3.2 m/s: about half a metre down); a kerb's drop is stepped."
    HardLand = "On foot", "foot.hardLand", "Hard landing from", "m/s", 6.5, [1.0, 20.0, 0.5]; "A fall faster than this lands hard (the landing clip)."
    Gravity = "World", "world.gravity", "Gravity", "m/s2", 9.81, [1.0, 20.0, 0.1]; "Gravity, for everything the physics moves."
    // ---- knocked down: the active ragdoll (ragdoll.rs, character.rs, lib.rs)
    HitMin = "Knocked down", "rag.hitMin", "Knocked from", "m/s", 1.5, [0.0, 10.0, 0.1]; "A vehicle slower than this passes through someone without touching them."
    Shove = "Knocked down", "rag.shove", "Only staggered below", "m/s", 2.6, [0.0, 10.0, 0.1]; "A vehicle slower than this staggers someone back (the shoved clip) rather than knocking them down."
    StaggerOn = "Knocked down", "rag.staggerOn", "Stagger clip", "", 1.0, [0.0, 1.0, 1.0], switch; "Below the speed above: the shoved clip (off: the balance behaviour stands it out)."
    StrikeLegs = "Knocked down", "rag.strikeLegs", "Legs swept", "x", 1.0, [0.0, 2.0, 0.05]; "How much of the vehicle's speed the legs take when struck (1: the bumper's)."
    StrikeBody = "Knocked down", "rag.strikeBody", "Upper body carried", "x", 1.0, [0.0, 3.0, 0.05]; "How much of it the hips, trunk, arms and head take (1: a half at the hips down to a tenth at the head)."
    StrikeLift = "Knocked down", "rag.strikeLift", "Lift off the bonnet", "/m/s", 0.07, [0.0, 0.3, 0.005]; "The hips' upward speed from the bonnet's edge, a share of the vehicle's speed."
    StruckT = "Knocked down", "rag.struckT", "Struck for", "s", 0.45, [0.05, 2.0, 0.05]; "How long the struck behaviour (legs gone, arms braced) lasts before the fall."
    StruckLegs = "Knocked down", "rag.struckLegs", "Struck: legs", "", 0.03, [0.0, 1.0, 0.01]; "The legs' muscles, struck."
    StruckArms = "Knocked down", "rag.struckArms", "Struck: arms", "", 0.6, [0.0, 1.0, 0.01]; "The arms' muscles bracing, struck."
    FallLegs = "Knocked down", "rag.fallLegs", "Falling: legs", "", 0.22, [0.0, 1.0, 0.01]; "The legs' muscles, falling (knees bent)."
    FallTrunk = "Knocked down", "rag.fallTrunk", "Falling: trunk", "", 0.35, [0.0, 1.0, 0.01]; "The trunk's muscles, falling."
    FallArms = "Knocked down", "rag.fallArms", "Falling: arms", "", 0.6, [0.0, 1.0, 0.01]; "The arms' muscles reaching out to break the fall."
    GroundMin = "Knocked down", "rag.groundMin", "Down at least", "s", 0.7, [0.0, 10.0, 0.1]; "How long someone lies curled and stirring, at the least."
    GroundPer = "Knocked down", "rag.groundPer", "Down longer", "s per m/s", 0.12, [0.0, 1.0, 0.01]; "And more by how hard they were hit."
    GroundMax = "Knocked down", "rag.groundMax", "Down at most", "s", 3.0, [0.0, 20.0, 0.1]; "How long at the most (before the limp and the get-up)."
    Limp = "Knocked down", "rag.limp", "Limp tone", "x", 1.0, [0.0, 5.0, 0.1]; "The little tone left lying still."
    GetUpWait = "Knocked down", "rag.getUpWait", "Lies still for", "s", 0.6, [0.0, 10.0, 0.1]; "How long limp before getting up."
    RiseClips = "Knocked down", "rag.riseClips", "Get-up clips", "", 1.0, [0.0, 1.0, 1.0], switch; "Up by Mixamo's get-ups (off: the lying pose blended into standing)."
    RiseRate = "Knocked down", "rag.riseRate", "Get-up speed", "x", 1.3, [0.3, 4.0, 0.05]; "How fast the get-up clips play."
    Muscle = "Knocked down", "rag.muscle", "Muscles", "x", 1.0, [0.0, 4.0, 0.05]; "Every muscle's stiffness and damping."
    Assist = "Knocked down", "rag.assist", "Balance", "x", 1.0, [0.0, 4.0, 0.05]; "The upright assist that stands out a shove (gravity's pull is about a third of it)."
    AssistFade = "Knocked down", "rag.assistFade", "Balance lasts", "s", 1.5, [0.1, 10.0, 0.1]; "Over how long the balance assist fades to a quarter."
    StandOut = "Knocked down", "rag.standOut", "Stood out after", "s", 1.6, [0.2, 10.0, 0.1]; "Still on their feet this long after a shove: back into the clips."
    RagFriction = "Knocked down", "rag.friction", "Body friction", "", 0.9, [0.0, 2.0, 0.05], spawn; "The ragdoll's bodies' friction. For people knocked down after."
    RagDamping = "Knocked down", "rag.damping", "Tumble damping", "", 0.6, [0.0, 5.0, 0.05], spawn; "How much the bodies' turning is held back. For people knocked down after."
    RagMass = "Knocked down", "rag.mass", "Body mass", "x", 1.0, [0.3, 3.0, 0.05], spawn; "The ragdoll's mass (77 kg), as a share. For people knocked down after."
    // ---- killed (lib.rs injure, run_over; ragdoll.rs dead)
    KillAt = "Killed", "kill.at", "Half killed at", "km/h", 50.0, [5.0, 150.0, 1.0]; "Struck by a vehicle this fast, one person in two is killed (they stay down, never get up)."
    KillSpread = "Killed", "kill.spread", "Spread", "km/h", 7.0, [0.5, 40.0, 0.5]; "How fast the odds rise about it (7: one in twenty at 30 km/h, nineteen in twenty at 70)."
    RunOver = "Killed", "kill.runOver", "Run over kills", "", 1.0, [0.0, 1.0, 1.0], switch; "A vehicle driven over someone lying on the ground kills them."
    BloodAt = "Killed", "kill.bloodAt", "Bleeds from", "km/h", 30.0, [0.0, 150.0, 1.0]; "Struck harder than this (or run over, or killed), blood oozes from under the body once it lies still."
    // ---- road rage (rage.rs, gesture.rs)
    RageOn = "Road rage", "rage.on", "Watch for near misses and bumps", "", 1.0, [0.0, 1.0, 1.0], switch; "The physics looks for near misses and bumps, and the graphs answer them."
    NearFast = "Road rage", "rage.fast", "Near miss from", "m/s", 6.0, [0.0, 30.0, 0.5]; "A vehicle passing at least this fast..."
    NearClose = "Road rage", "rage.close", "Near miss within", "m", 1.5, [0.1, 5.0, 0.05]; "...within this of someone's side, not touching, is a near miss."
    NearCool = "Road rage", "rage.cool", "Near miss again after", "s", 4.0, [0.0, 30.0, 0.5]; "No near miss for the same person again for this long."
    BumpV = "Road rage", "rage.bumpV", "Bump from", "m/s", 0.8, [0.0, 5.0, 0.05]; "The player pushing into someone faster than this bumps them..."
    BumpR = "Road rage", "rage.bumpR", "Bump within", "m", 0.85, [0.3, 3.0, 0.05]; "...when their middles are within this."
    BumpCool = "Road rage", "rage.bumpCool", "Bump again after", "s", 1.2, [0.0, 10.0, 0.1]; "No bump for the same person again for this long."
    Leave = "Road rage", "rage.leave", "Let go past", "m", 5.0, [1.0, 50.0, 0.5]; "Someone raged at who gets further than this is let go."
    Turn = "Road rage", "rage.turn", "Turn to face", "rad/s", 4.0, [0.5, 20.0, 0.5]; "How fast someone raging turns to face who they rage at."
    Fade = "Road rage", "rage.fade", "Gesture fade", "s", 0.25, [0.02, 2.0, 0.01]; "A gesture fades in and out over this."
    // ---- damage (damage.rs, lib.rs, traffic.rs)
    DentDv = "Damage", "dmg.dentDv", "Dent from", "m/s", 1.2, [0.0, 20.0, 0.1]; "A jolt in a vehicle's speed bigger than this dents it."
    DentDepth = "Damage", "dmg.depth", "Dent depth", "x", 1.0, [0.0, 5.0, 0.05]; "How deep a jolt dents."
    DentRadius = "Damage", "dmg.radius", "Dent width", "x", 1.0, [0.2, 4.0, 0.05]; "How wide."
    MaxPush = "Damage", "dmg.maxPush", "Crumple at most", "m", 0.45, [0.0, 2.0, 0.01]; "No part of a body pushed in further than this."
    BreakOn = "Damage", "dmg.breakOn", "Lamps and glass break", "", 1.0, [0.0, 1.0, 1.0], switch; "Lamps and windows in a dent shatter (off: they dent with the body)."
    LampBreak = "Damage", "dmg.lampBreak", "Lamps break at", "m", 0.012, [0.0, 0.2, 0.001]; "A lamp pushed in this far anywhere breaks whole."
    GlassBreak = "Damage", "dmg.glassBreak", "Glass breaks at", "m", 0.02, [0.0, 0.2, 0.001]; "A window's piece pushed in this far breaks whole."
    TakeDv = "Damage", "dmg.takeDv", "Street car taken from", "m/s", 2.0, [0.0, 20.0, 0.1]; "A street car struck harder than this becomes the physics' (it slides, dents, its driver's gone)."
    // ---- a vehicle's condition (health.rs)
    HlOn = "Condition", "hl.on", "Vehicles wear and break", "", 1.0, [0.0, 1.0, 1.0], switch; "Engines, wheels, lids and tanks suffer from crashes, fuel is burnt, dirt gathers (off: a crash dents and nothing more)."
    HlFrom = "Condition", "hl.from", "A knock costs nothing under", "m/s", 2.8, [0.0, 15.0, 0.1]; "A crash that takes less speed than this from a vehicle hurts nothing but its paint (2.8: 10 km/h)."
    HlDead = "Condition", "hl.dead", "The engine dies at", "m/s", 25.5, [5.0, 60.0, 0.5]; "A crash at the nose that takes this much speed kills the engine; half way to it, half of it (25.5: a wall at some 90 km/h)."
    HlBody = "Condition", "hl.body", "The body's share", "x", 0.7, [0.0, 2.0, 0.05]; "How much of what a crash does to an engine the body as a whole takes, wherever it was struck."
    HlWheelFrom = "Condition", "hl.wheelFrom", "A wheel suffers from", "m/s", 5.5, [0.5, 30.0, 0.1]; "A crash right at a wheel that takes this much speed begins to hurt it: flat or bent at a fifth of the way to the next, both at half..."
    HlWheelOff = "Condition", "hl.wheelOff", "A wheel comes off at", "m/s", 12.5, [1.0, 50.0, 0.1]; "...and this much takes it off."
    HlKerb = "Condition", "hl.kerb", "A kerb hurts from", "m/s", 11.5, [2.0, 40.0, 0.5]; "A 15 cm kerb taken faster than this hurts a car's wheel (11.5: 41 km/h), and by the square of it: off at half as fast again."
    HlFall = "Condition", "hl.fall", "A landing hurts from", "m/s", 7.5, [1.0, 30.0, 0.5]; "A wheel that comes down faster than this is hurt (7.5: a drop of 2.9 m)."
    HlRim = "Condition", "hl.rim", "A flat is the rim after", "m", 700.0, [20.0, 5000.0, 10.0]; "Driven this far on a flat tyre, nothing but the rim is left."
    HlTank = "Condition", "hl.tank", "The tank is holed from", "m/s", 11.0, [2.0, 50.0, 0.5]; "A crash at the tail that takes this much speed holes the tank: it leaks, and a hard one catches fire."
    HlLid = "Condition", "hl.lid", "A lid tears off at", "m/s", 17.5, [3.0, 60.0, 0.5]; "A crash square at the nose (the bonnet) or the tail (the boot) that takes this much speed tears the lid off."
    HlFly = "Condition", "hl.fly", "An open bonnet flies from", "m/s", 19.4, [3.0, 60.0, 0.1]; "Driven faster than this with the bonnet sprung, it flies up and then tears off (19.4: 70 km/h; the boot from half as fast again)."
    HlFuelFor = "Condition", "hl.fuelFor", "A tank lasts", "min", 45.0, [0.1, 600.0, 1.0]; "A full tank lasts this long of ordinary driving."
    HlThirst = "Condition", "hl.thirst", "Thirst under load", "x", 3.0, [0.0, 20.0, 0.1]; "How much more the engine burns flat out than idling (set so ordinary driving is what the minutes above say)."
    HlFuseMin = "Condition", "hl.fuseMin", "Fuse, shortest", "s", 8.0, [0.2, 120.0, 0.5]; "From catching fire to the explosion, at least this (less for a wrecked body)..."
    HlFuseMax = "Condition", "hl.fuseMax", "Fuse, longest", "s", 20.0, [0.2, 240.0, 0.5]; "...and at most this. Every further blow shortens it."
    HlCook = "Condition", "hl.cook", "Out of a burning car in", "s", 6.0, [0.5, 120.0, 0.5]; "The player stays in the fire this long before it throws them out."
    HlBlastR = "Condition", "hl.blastR", "Explosion's reach", "m", 12.0, [1.0, 60.0, 0.5]; "How far an explosion throws things."
    HlBlastPush = "Condition", "hl.blastPush", "Explosion's push", "m/s", 11.0, [0.0, 60.0, 0.5]; "How fast it sends off what stands beside it (a car of 1400 kg half of it)."
    HlKill = "Condition", "hl.kill", "Explosion kills within", "m", 4.5, [0.0, 30.0, 0.5]; "People this near die of it; further off they are thrown down."
    HlChainR = "Condition", "hl.chainR", "Chain: catches within", "m", 7.0, [0.0, 40.0, 0.5]; "A vehicle this near an explosion (side to side) may catch fire and blow up in its turn, a few seconds later."
    HlChainMax = "Condition", "hl.chainMax", "Chain: at most", "vehicles", 12.0, [0.0, 40.0, 1.0]; "How many deep a chain goes."
    HlBurnFor = "Condition", "hl.burnFor", "A wreck burns for", "s", 60.0, [1.0, 600.0, 1.0]; "After the explosion."
    HlHeat = "Condition", "hl.heat", "A fire spreads in", "s", 25.0, [1.0, 600.0, 1.0]; "A vehicle right beside a burning one catches from it after about this long."
    HlSoft = "Condition", "hl.soft", "Dirty after, on earth", "m", 900.0, [20.0, 20000.0, 10.0]; "Driven this far on earth, sand or grass, a clean vehicle is two thirds dirty (sooner in the rain)."
    HlRoad = "Condition", "hl.road", "Dirty after, on roads", "km", 60.0, [0.5, 2000.0, 0.5]; "... and this far on a road."
    HlWash = "Condition", "hl.wash", "Rain washes in", "s", 260.0, [5.0, 3600.0, 5.0]; "Hard rain has most of the dirt off in about this long."
    HlAgeKm = "Condition", "hl.ageKm", "A new one is old after", "km", 1500.0, [10.0, 100000.0, 10.0]; "Driven this far (a wrecked body ages up to three times as fast)."
    HlAlarmShare = "Condition", "hl.alarmShare", "Cars with an alarm", "of them", 0.72, [0.0, 1.0, 0.01]; "Of the private cars that are not old."
    HlAlarmFor = "Condition", "hl.alarmFor", "An alarm goes for", "s", 25.0, [0.0, 300.0, 1.0]; "0: no alarm ever goes."
    HlAlarmR = "Condition", "hl.alarmR", "An explosion sets off within", "m", 45.0, [0.0, 200.0, 1.0]; "Parked cars' alarms this near an explosion go."
    HlThief = "Condition", "hl.thief", "Somebody else's car rings", "of times", 0.35, [0.0, 1.0, 0.05]; "How often getting into a parked car one never drove sets its alarm off."
    // ---- the player's energy, tiredness and sweat (stamina.rs, lib.rs)
    StamOn = "Tiring", "stam.on", "Tiring", "", 1.0, [0.0, 1.0, 1.0], switch; "Jogging and running spend the player's energy; too little of it and a run is a jog, none and a jog is a walk (off: always fresh)."
    StamRunFor = "Tiring", "stam.runFor", "A fresh run lasts", "m", 300.0, [50.0, 3000.0, 10.0]; "From fresh, how far a run goes before it falls to a jog."
    StamJogFor = "Tiring", "stam.jogFor", "A fresh jog lasts", "m", 1500.0, [100.0, 10000.0, 50.0]; "From fresh, how far a jog goes before it falls to a walk."
    StamRunNeeds = "Tiring", "stam.runNeeds", "A run needs", "of the energy", 0.3, [0.05, 0.9, 0.05]; "With less of the energy left than this, Shift is a jog."
    StamBack = "Tiring", "stam.back", "A pace comes back", "over where it went", 0.2, [0.05, 0.5, 0.05]; "A pace that was lost comes back once the energy is this much over where it was lost (a jog at this, a run at what it needs plus this), so the pace does not flicker."
    StamSlope = "Tiring", "stam.slope", "Uphill costs", "x the grade", 6.0, [0.0, 20.0, 0.5]; "Uphill a metre costs 1 + this x the slope's grade as much as on the flat (6: half as much again up 1 in 12), in energy and in sweat."
    StamWalkBack = "Tiring", "stam.walkBack", "Walking, all back in", "s", 90.0, [5.0, 600.0, 5.0]; "Walking, an empty player has all the energy the tiredness leaves in this long."
    StamStandBack = "Tiring", "stam.standBack", "Standing, all back in", "s", 45.0, [5.0, 600.0, 5.0]; "Standing still, lying or sitting at the wheel, in this long."
    StamTire = "Tiring", "stam.tire", "Deep tiredness", "of what is spent", 0.3, [0.0, 1.0, 0.05]; "Of the energy spent, the share that becomes deep tiredness: what walking does not give back (a whole fresh energy spent leaves a walk 1 - this of it at most)."
    StamTiredMax = "Tiring", "stam.tiredMax", "Deepest tiredness", "of the energy", 0.5, [0.0, 0.8, 0.05]; "The most the deep tiredness takes: however long the day, walking gets back at least 1 - this."
    StamRestFor = "Tiring", "stam.restFor", "Rested in", "s", 300.0, [10.0, 1800.0, 10.0]; "Standing still, lying or sitting at the wheel, the deepest tiredness is gone in this long (walking does not take it away)."
    StamPant = "Tiring", "stam.pant", "Out of breath", "x", 1.0, [0.0, 2.5, 0.1]; "How much the chest heaves and the shoulders sink when out of breath (0: not shown)."
    StamRate = "Tiring", "stam.rate", "All of it faster", "x", 1.0, [0.25, 30.0, 0.25]; "The tiring, the getting back, the sweat and the drying all run this many times faster: for a test (10: a fresh run lasts 30 m)."
    SweatOn = "Sweat", "sweat.on", "Sweat", "", 1.0, [0.0, 1.0, 1.0], switch; "Jogging and running make the player sweat, and enough sweat wets the top they wear (off: always dry)."
    SweatFor = "Sweat", "sweat.for", "Drenched after", "m", 1500.0, [100.0, 10000.0, 50.0]; "From dry, how far jogging or running goes before the skin is as sweaty as it gets (a run and a jog sweat the same a metre; uphill more)."
    SweatDry = "Sweat", "sweat.dry", "Skin dry in", "s", 300.0, [10.0, 1800.0, 10.0]; "Walking or standing, a drenched skin is dry in this long."
    SweatWetFrom = "Sweat", "sweat.wetFrom", "The top wets from", "of the sweat", 0.35, [0.0, 0.95, 0.05]; "The top starts to wet once the skin's sweat is over this, and is soaked through when the skin is drenched."
    SweatSoak = "Sweat", "sweat.soak", "The top soaks in", "s", 45.0, [1.0, 600.0, 1.0]; "How long the cloth takes to soak as far as the sweat asks."
    SweatClothDry = "Sweat", "sweat.clothDry", "The top dry in", "s", 600.0, [10.0, 3600.0, 10.0]; "A soaked top is dry in this long once the skin under it is (cloth dries slower than skin)."
}

pub const N: usize = DEFS.len();

static VALUES: [AtomicU32; N] = {
    let mut a = [const { AtomicU32::new(0) }; N];
    let mut i = 0;
    while i < N {
        a[i] = AtomicU32::new(DEFS[i].def.to_bits());
        i += 1;
    }
    a
};

/// a tunable's value now
#[inline]
pub fn get(t: T) -> f32 {
    f32::from_bits(VALUES[t as usize].load(Relaxed))
}

/// a switch's value now
#[inline]
pub fn on(t: T) -> bool {
    get(t) >= 0.5
}

fn esc(s: &str, out: &mut String) {
    for c in s.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            _ => out.push(c),
        }
    }
}

/// The table as JSON: [{ key, group, label, unit, def, min, max, step, spawn, switch, doc }] in its order (an index is
/// a tunable's number for set_tune)
#[wasm_bindgen]
pub fn tune_info() -> String {
    let mut s = String::with_capacity(N * 260);
    s.push('[');
    for (i, d) in DEFS.iter().enumerate() {
        if i > 0 {
            s.push(',');
        }
        s.push_str("{\"key\":\"");
        esc(d.key, &mut s);
        s.push_str("\",\"group\":\"");
        esc(d.group, &mut s);
        s.push_str("\",\"label\":\"");
        esc(d.label, &mut s);
        s.push_str("\",\"unit\":\"");
        esc(d.unit, &mut s);
        s.push_str(&format!("\",\"def\":{},\"min\":{},\"max\":{},\"step\":{},\"spawn\":{},\"switch\":{},\"doc\":\"", d.def, d.min, d.max, d.step, d.spawn, d.switch));
        esc(d.doc, &mut s);
        s.push_str("\"}");
    }
    s.push(']');
    s
}

/// tunable `k` set to `v` (clamped to its range); false when there is no such tunable
#[wasm_bindgen]
pub fn set_tune(k: u32, v: f32) -> bool {
    let Some(d) = DEFS.get(k as usize) else { return false };
    let v = if v.is_finite() { v.clamp(d.min, d.max) } else { d.def };
    VALUES[k as usize].store(v.to_bits(), Relaxed);
    true
}

/// tunable `k`'s value now (NaN: no such tunable)
#[wasm_bindgen]
pub fn get_tune(k: u32) -> f32 {
    if (k as usize) < N { f32::from_bits(VALUES[k as usize].load(Relaxed)) } else { f32::NAN }
}

/// every tunable back to its default
#[wasm_bindgen]
pub fn tune_reset() {
    for (i, d) in DEFS.iter().enumerate() {
        VALUES[i].store(d.def.to_bits(), Relaxed);
    }
}
