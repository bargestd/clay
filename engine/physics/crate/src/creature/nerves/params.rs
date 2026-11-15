// Every number the nervous system decides with, in one table: its key, group, label, unit, range, default and what it
// does, so a page can put each on a slider (params_json) and a game can set any of them by key, per creature. Lengths
// and times are in the reference adult's terms (plan.rs scale_len and scale_time convert); stiffness is a natural
// frequency in rad/s (Euphoria's scale), damping a ratio.
macro_rules! params {
    ($( $id:ident, $key:literal, $group:literal, $label:literal, $unit:literal, $def:expr, $min:expr, $max:expr, $doc:literal; )*) => {
        #[allow(non_camel_case_types, clippy::upper_case_acronyms)]
        #[derive(Clone, Copy, Debug, PartialEq, Eq)]
        #[repr(usize)]
        pub enum P { $( $id, )* }
        pub const COUNT: usize = [$( P::$id ),*].len();
        pub struct Def { pub key: &'static str, pub group: &'static str, pub label: &'static str, pub unit: &'static str, pub def: f32, pub min: f32, pub max: f32, pub doc: &'static str }
        pub const DEFS: [Def; COUNT] = [ $( Def { key: $key, group: $group, label: $label, unit: $unit, def: $def, min: $min, max: $max, doc: $doc }, )* ];
    };
}

params! {
    // ---- the body as a whole
    Strength, "body.strength", "Body", "Strength", "x", 1.0, 0.1, 2.5, "All the muscles' strength against an average adult's (frail 0.6, athletic 1.4)";
    Health, "body.health", "Body", "Health", "", 1.0, 0.0, 1.0, "How well the body is: weak and slow to rise when low; nothing below 0.05";
    Tone, "body.tone", "Body", "Resting tone", "", 0.06, 0.0, 0.4, "The muscles' strength left when relaxed (lying, this and a little more)";
    OutTone, "body.out_tone", "Body", "Tone knocked out", "", 0.02, 0.0, 0.4, "The muscles' strength left knocked out: they hold the body as it is no harder than this. At 0.06 a body knocked out on a car's bonnet stood on its head there, legs straight up, for 0.4 s";
    PainScale, "body.pain", "Body", "Pain from hits", "x", 1.0, 0.0, 3.0, "How much a hit hurts (pain weakens the part hit and draws a hand to it)";
    Knockout, "body.knockout", "Body", "Knocked out at", "m/s", 7.0, 2.0, 30.0, "A blow to the head that changes its speed by this much knocks the body out";
    Fatigue, "body.fatigue", "Body", "Tiring", "x", 1.0, 0.0, 5.0, "How fast hard work tires the muscles";
    Grip, "body.grip", "Body", "Planted feet hold", "", 1.0, 0.0, 1.0, "A planted foot is held where it stands (static friction kept exactly) until it steps, lifts, or is pushed along harder than its friction holds; 0: the solver's friction alone, which lets a loaded foot creep a few centimetres a second";
    // (its simulation level: extra solver passes and extra solver substeps, by what it is doing; each pass solves the
    // whole body (the vendored Rapier's articulations, docs/plan.md D13) and its contacts again)
    SteadyPasses, "body.steady_passes", "Body", "Solver passes when steady", "", 1.0, 0.0, 15.0, "Extra solver passes once it has stood steady half a second, or lies still (no extra substeps then). One is the default (Kobina, 30 Oct; none from 27 Oct): with none its servos never converge and the whole body trembles at 11.6 Hz, about 1.6 mm at the hands; one stills it for about 3.5 us a step standing";
    SteadySubsteps, "body.steady_substeps", "Body", "Solver substeps when steady", "", 0.0, 0.0, 8.0, "Extra solver substeps once it has stood steady half a second, or lies still";
    FeelGround, "body.feel_ground", "Body", "Feels uneven ground", "", 1.0, 0.0, 1.0, "Feels the ground under each foot and where a foot will come down (a ray each, only once it has moved): it stands, steps and walks on slopes, kerbs and stairs. 0: the ground under its centre of mass everywhere, as if flat";
    ReactPasses, "body.react_passes", "Body", "Solver passes catching itself", "", 2.0, 0.0, 15.0, "Extra solver passes while it catches itself (a shove pushing it off its feet, a foot swinging, a landing taken): each pass solves the whole body again against its contacts";
    ReactSubsteps, "body.react_substeps", "Body", "Solver substeps catching itself", "", 0.0, 0.0, 8.0, "Extra solver substeps while it catches itself (about 4 us each for a human)";
    MovingPasses, "body.moving_passes", "Body", "Solver passes standing", "", 2.0, 0.0, 15.0, "Extra solver passes while it stands otherwise: settling, swaying, an animal on its four feet";
    MovingSubsteps, "body.moving_substeps", "Body", "Solver substeps standing", "", 0.0, 0.0, 8.0, "Extra solver substeps while it stands otherwise";
    LiePasses, "body.lie_passes", "Body", "Solver passes lying", "", 1.0, 0.0, 15.0, "Extra solver passes while it lies awake and moving (hurt, writhing, readying to get up). One is the default (Kobina, 30 Oct): with none its hands tremble at 15 to 20 Hz, p95 8 mm a step against 3.5; one costs about 2.5 us a step";
    FallPasses, "body.fall_passes", "Body", "Solver passes falling", "", 0.0, 0.0, 15.0, "Extra solver passes while it falls, flies or is out cold and moving (not a landing it takes on its feet): Rapier's own single pass is enough for a body that is not holding itself up, and one more costs 10 us a step falling and 16 out cold for no steadier a body (30 Oct)";
    FallSubsteps, "body.fall_substeps", "Body", "Solver substeps falling", "", 0.0, 0.0, 8.0, "Extra solver substeps while it falls, flies, lies moving or is out cold";
    FallRounds, "body.fall_rounds", "Body", "Muscle rounds falling", "", 1.0, 1.0, 3.0, "While it falls, flies, lies moving or is out cold: the most times a solver pass solves the whole body again for the muscles that reach their strength and let go (3 otherwise). A limp body's weak muscles flip most passes, and three rounds settled only a third of them anyway";

    // ---- the nervous system's delays
    ReflexDelay, "nerve.reflex", "Nerves", "Reflex delay", "s", 0.035, 0.0, 0.15, "Spinal reflexes (stretch, withdrawal): about 25 to 50 ms";
    PostureDelay, "nerve.posture", "Nerves", "Postural delay", "s", 0.09, 0.0, 0.3, "Automatic balance responses (a step, the arms out): about 100 ms";
    ReactDelay, "nerve.react", "Nerves", "Reaction delay", "s", 0.17, 0.0, 0.5, "Chosen reactions (brace, protect the head, catch the fall): 150 to 250 ms";
    Overwhelm, "nerve.overwhelm", "Nerves", "Overwhelmed at", "m/s", 3.0, 0.5, 30.0, "A blow that changes a part's speed by this much (a car's bumper, a heavy thing thrown) leaves the muscles slack, at their resting tone, until the body can react (the reaction delay after the last such blow): struck by a car it wraps over the bonnet. Held at 80 % of its strength, a person struck at 40 km/h stood on its head on the bonnet, legs straight up, for 0.4 s";
    Startle, "nerve.startle", "Nerves", "Startle at", "m/s", 1.2, 0.1, 10.0, "A hit that changes a part's speed by this much startles (a flinch)";

    // ---- balance (the brainstem)
    LegStiffness, "bal.legs", "Balance", "Leg stiffness", "rad/s", 13.0, 2.0, 20.0, "How firmly the standing legs hold (Euphoria 6 to 16)";
    LegDamping, "bal.legs_damping", "Balance", "Leg damping", "", 1.0, 0.2, 3.0, "1 is critically damped";
    TrunkStiffness, "bal.trunk", "Balance", "Trunk stiffness", "rad/s", 11.0, 2.0, 20.0, "How firmly the spine holds the posture";
    ArmStiffness, "bal.arms", "Balance", "Arm stiffness", "rad/s", 7.0, 1.0, 20.0, "Arms while balancing";
    NeckStiffness, "bal.neck", "Balance", "Neck stiffness", "rad/s", 11.0, 2.0, 20.0, "Holds the head up and steady";
    OpposeGravity, "bal.gravity", "Balance", "Oppose gravity", "", 1.0, 0.0, 1.5, "Share of the body's weight the muscles hold up on top of the springs";
    AnkleGain, "bal.ankle", "Balance", "Ankle strategy", "", 1.0, 0.0, 3.0, "How hard the legs pull the centre of mass back over the feet";
    VelocityGain, "bal.velocity", "Balance", "Speed feedback", "", 1.0, 0.0, 3.0, "How much of the body's speed (through the capture point) the legs counter";
    MaxShift, "bal.shift", "Balance", "Largest hip shift", "m", 0.14, 0.02, 0.4, "How far the hips may move to bring the body back";
    KneeBend, "bal.knees", "Balance", "Knee bend", "rad", 0.12, 0.0, 1.0, "How bent the standing knees are";
    HipStrategy, "bal.hip", "Balance", "Hip strategy", "", 0.8, 0.0, 3.0, "Bending at the hips against a push the ankles cannot hold";
    ArmsOut, "bal.arms_out", "Balance", "Arms out", "", 0.7, 0.0, 2.0, "Arms thrown out against a push";
    StepMargin, "bal.margin", "Balance", "Step margin", "m", 0.03, -0.1, 0.2, "Steps once the capture point is this close to the edge of the feet";
    Prediction, "bal.predict", "Balance", "Step prediction", "s", 0.14, 0.0, 0.6, "Steps to where the body will be this far ahead: longer, fewer and bigger steps";
    StepTime, "bal.step_time", "Balance", "Step time", "s", 0.3, 0.12, 0.8, "How long a step's swing takes";
    StepHeight, "bal.step_height", "Balance", "Step height", "m", 0.07, 0.0, 0.3, "How high the swinging foot lifts";
    MaxStep, "bal.max_step", "Balance", "Longest step", "m", 0.75, 0.2, 1.5, "The longest step it will take";
    MaxSteps, "bal.max_steps", "Balance", "Steps before falling", "", 14.0, 1.0, 50.0, "Gives up after this many steps without settling";
    GiveUpLean, "bal.give_up_lean", "Balance", "Gives up at lean", "rad", 0.8, 0.2, 1.5, "The body's lean (its centre of mass from upright over its feet) past which it falls";
    GiveUpHeight, "bal.give_up_height", "Balance", "Gives up at height", "", 0.6, 0.2, 0.95, "Falls once the centre of mass sinks below this share of its standing height";
    AssistUpright, "bal.assist", "Balance", "Stay-upright assist", "N m", 120.0, 0.0, 600.0, "A helping torque that keeps the trunk upright while it stands and steps (Euphoria's stayUpright), at most this for an average adult; 0: the muscles alone";
    AssistRate, "bal.assist_rate", "Balance", "Assist stiffness", "rad/s", 7.0, 1.0, 20.0, "How quickly the assist rights the trunk";

    // ---- staggering (balance.rs: Euphoria's staggerFall; once its balance has needed two steps, or it was knocked off a
    // walk, and its capture point is well outside its feet: how hard is the urgency, 0..1)
    StaggerLoss, "bal.stagger_loss", "Staggering", "Weakening a step", "", 0.06, 0.0, 0.5, "The legs' strength lost each staggering step (falls in the end)";
    StaggerTurn, "stagger.turn", "Staggering", "Turns into it", "rad/s", 1.0, 0.0, 8.0, "Turns towards where it is going while it staggers (Euphoria's staggerFall turns towards the velocity), a capped helping torque about the vertical with it; none when it goes backwards; 0: it keeps facing the way it did. Faster cost standing pushes (3 rad/s: 41 of 72 stood against 47, 29 Oct)";
    StaggerQuick, "stagger.quick", "Staggering", "Step time", "x", 1.0, 0.5, 1.0, "Its steps' time while it staggers, against a calm step's (the urgency already quickens them up to 1.3 times). Quicker cost standing pushes (0.85: 41 of 72 stood against 47, 29 Oct)";
    StaggerLean, "stagger.lean", "Staggering", "Leans into it", "rad s/m", 0.0, 0.0, 0.6, "The trunk leans the way it goes, this much a metre a second, by the urgency (the upper body ahead of the feet, as a stumble looks). Off by default: it throws the body further the way it falls (0.15: 43 of 72 standing pushes stood against 47, 29 Oct)";
    StaggerArms, "stagger.arms", "Staggering", "Arms flail", "", 1.0, 0.0, 2.0, "The arms thrown out and circling while it staggers (Euphoria's armsWindmill), by the urgency";
    StaggerArmRate, "stagger.arm_rate", "Staggering", "Flailing rate", "Hz", 1.8, 0.5, 4.0, "";
    StaggerLook, "stagger.look", "Staggering", "Looks where it goes", "", 1.0, 0.0, 1.0, "The head turns to where it is going and down at the ground there";
    StaggerWalk, "stagger.walk", "Staggering", "Stumbles on in its walk", "", 1.0, 0.0, 1.0, "Knocked off its walk, it stumbles on in it: the walk keeps going, its path follows the body, the pins ease off and each swinging foot lands where the body's momentum needs it, until it has caught itself; only what that cannot hold goes to standing balance. 0: it lets go at once, as before";
    StaggerCatch, "stagger.catch", "Staggering", "Foot placement", "", 1.0, 0.0, 2.0, "Stumbling on in its walk: how far a swinging foot goes towards where the knock is taking the body (1: under its capture point, the point it would come to rest over)";
    StaggerGiveUp, "stagger.give_up", "Staggering", "Gives up at lean", "rad", 0.95, 0.2, 1.5, "While it staggers: the lean past which it falls (gives up standing at bal.give_up_lean); its steps chase a capture point however far out, until the lean, the height or the steps run out";

    // ---- falling
    FallArms, "fall.arms", "Falling", "Arm stiffness", "rad/s", 15.0, 2.0, 20.0, "Arms reaching to break the fall";
    FallTrunk, "fall.trunk", "Falling", "Trunk stiffness", "rad/s", 9.0, 1.0, 20.0, "The trunk while falling";
    FallLegs, "fall.legs", "Falling", "Leg stiffness", "rad/s", 5.0, 1.0, 20.0, "The legs give way";
    FallReach, "fall.reach", "Falling", "Reach ahead", "", 1.3, 0.4, 2.5, "Where the hands aim: this many chest heights ahead";
    ArmsApart, "fall.apart", "Falling", "Arms apart", "", 0.5, 0.0, 1.0, "Hands from together to twice the shoulder width";
    Absorb, "fall.absorb", "Falling", "Absorb", "s", 0.2, 0.0, 1.0, "Time the arms give under the landing";
    TwistBack, "fall.twist", "Falling", "Twist when falling back", "", 0.5, 0.0, 1.0, "Turns to land on the hands rather than the back";
    ProtectHead, "fall.protect", "Falling", "Protect the head at", "m/s", 6.0, 1.0, 20.0, "Falling or tumbling faster than this: hands to the head instead";

    // ---- in the air
    AirAfter, "air.after", "Airborne", "High fall after", "s", 0.25, 0.05, 2.0, "Time off the ground before flailing";
    Windmill, "air.windmill", "Airborne", "Arms windmill", "", 1.0, 0.0, 2.0, "The arms circling in the air";
    Pedal, "air.pedal", "Airborne", "Legs pedal", "", 0.8, 0.0, 2.0, "The legs cycling in the air";
    Rhythm, "air.rhythm", "Airborne", "Rhythm", "Hz", 1.3, 0.3, 4.0, "Windmill and pedalling speed";
    LandTime, "air.land", "Airborne", "Prepare to land", "s", 0.3, 0.05, 1.0, "Readies the legs this long before touching down";
    Orient, "air.orient", "Airborne", "Orient helper", "N m", 120.0, 0.0, 600.0, "A helping torque that turns the body feet first for a landing it can make (Euphoria's orientate)";

    // ---- reactions
    BraceTime, "brace.time", "Reactions", "Brace when", "s", 0.55, 0.0, 1.5, "Something will hit within this: arms up to meet it";
    BraceStiffness, "brace.stiffness", "Reactions", "Brace stiffness", "rad/s", 14.0, 2.0, 20.0, "Arms meeting the blow";
    LeanAway, "brace.lean", "Reactions", "Lean away", "", 0.4, -1.0, 1.0, "Leans away from what comes (negative: towards it)";
    Looseness, "hit.loose", "Reactions", "Looseness after a hit", "s", 0.25, 0.0, 1.5, "The hit region goes slack this long";
    ReachWound, "hit.reach", "Reactions", "Reach for the wound", "", 1.0, 0.0, 1.0, "A hand goes to a part that hurts";
    LookAt, "look.on", "Reactions", "Look at threats", "", 1.0, 0.0, 1.0, "The head turns to what comes and to where it was hit";

    // ---- holding on (senses reach_around; behave reach_hold; the creature's hand holds; balance's edges)
    Holds, "hold.on", "Holding on", "Reaches for holds", "", 1.0, 0.0, 1.0, "Falling, staggering or teetering, the arms go for a wall, a rail, a post or an edge within reach the way it goes: the palms flat on a wall to take the body's weight, a hand closing round a rail, a post or an edge and holding on. 0: the ground's catch only";
    HoldGrip, "hold.grip", "Holding on", "Grip", "N", 450.0, 0.0, 1500.0, "How hard a hand holds on (each way; scaled by strength and size): a man's grip slips at about 450 N. Pulled harder, it slides, and pulled 10 cm off, it lets go";
    HoldFor, "hold.for", "Holding on", "Lets go after steady", "s", 1.0, 0.1, 10.0, "Standing steady this long with a hand holding on, it lets go";
    Teeter, "teeter.on", "Holding on", "Teeters at an edge", "", 1.0, 0.0, 1.0, "At a drop (teeter.drop or deeper) it will not step off: it bends at the hips, windmills its arms and steps back from it. 0: it steps where its balance says, edge or not";
    TeeterDrop, "teeter.drop", "Holding on", "An edge is a drop of", "m", 0.4, 0.15, 3.0, "Ground this much lower than where it stands, where a step would come down, is an edge";

    // ---- on the ground
    Writhe, "ground.writhe", "On the ground", "Writhe", "", 0.6, 0.0, 2.0, "How much it writhes when hurt";
    WritheSpeed, "ground.writhe_speed", "On the ground", "Writhe speed", "Hz", 0.6, 0.1, 3.0, "";
    StayDown, "ground.stay", "On the ground", "Stays down", "s", 2.0, 0.0, 30.0, "How long it stays down before getting up, longer the harder the fall (1.5 times this after a 2 m/s knock, 3 after 8 m/s, at most 4); writhing fades over it";
    GetUp, "ground.get_up", "On the ground", "Gets up", "", 1.0, 0.0, 1.0, "Whether it gets up when it can";

    // ---- getting up (getup.rs: a motion-capture clip through the muscles, a capped helper at the pelvis and chest)
    GetUpSpeed, "getup.speed", "Getting up", "Clip speed", "x", 1.0, 0.3, 2.0, "How fast the get-up plays against the motion capture";
    GetUpStiffness, "getup.stiffness", "Getting up", "Joint stiffness", "rad/s", 12.0, 2.0, 20.0, "How firmly the joints follow the clip";
    GetUpAssist, "getup.assist", "Getting up", "Helper force", "x weight", 1.0, 0.0, 2.0, "The most the helping force at the pelvis and chest gives, against the body's weight (0: the muscles alone)";
    GetUpLift, "getup.lift", "Getting up", "Helper carries", "", 0.0, 0.0, 1.0, "The share of the risen body's weight the helper carries on top of steering it along the clip (0: the legs and arms carry it all; carrying more uses up the helper's strength and it steers worse)";
    GetUpRate, "getup.rate", "Getting up", "Helper stiffness", "rad/s", 6.0, 1.0, 20.0, "How tightly the helper keeps the body on the clip's path";
    GetUpPasses, "getup.passes", "Getting up", "Solver passes", "", 1.0, 0.0, 15.0, "Extra solver passes while it gets up. One is the default (Kobina, 30 Oct): with none the feet tremble at 11.6 Hz, about 4 mm, as it rises; one costs about 3 us a step";
    GetUpSubsteps, "getup.substeps", "Getting up", "Solver substeps", "", 0.0, 0.0, 8.0, "Extra solver substeps while it gets up";
    GetUpTorque, "getup.torque", "Getting up", "Helper torque", "N m", 300.0, 0.0, 1500.0, "The most the helper turns the trunk towards the clip's, for an average adult";

    // ---- moving by motion capture (moving.rs: a walk or run loop through the muscles, the pelvis and chest pinned to
    // its path; the pins let go when it is knocked further than they hold, and the nervous system has it)
    MoveStiffness, "move.stiffness", "Moving", "Joint stiffness", "rad/s", 14.0, 2.0, 25.0, "How firmly the joints follow the walk or run";
    MovePin, "move.pin", "Moving", "Pins' strength", "x weight", 0.5, 0.0, 2.0, "The most the pins at the pelvis and chest give, against the body's weight: stronger, it shrugs off harder knocks before its own balance has to take over";
    MoveRate, "move.rate", "Moving", "Pins' stiffness", "rad/s", 12.0, 1.0, 25.0, "How tightly the pins keep the body on the clip's path";
    MoveTorque, "move.torque", "Moving", "Pins' torque", "N m", 300.0, 0.0, 1500.0, "The most the pins turn the trunk towards the clip's, for an average adult";
    MoveGive, "move.give", "Moving", "Let go when off by", "m", 0.12, 0.03, 0.6, "The pelvis this far off the clip's path: the pins let go and its balance takes it (it steps, staggers or falls)";
    MoveResume, "move.resume", "Moving", "Walks on after", "s", 0.8, 0.0, 10.0, "Standing steady this long after being knocked, it walks on";
    MoveTurn, "move.turn", "Moving", "Turns at", "rad/s", 1.5, 0.1, 6.0, "The fastest it turns towards the way it is sent";
    MoveTwist, "move.twist", "Moving", "Hip twists in turns", "rad", 0.5, 0.0, 0.6, "How far a planted foot's hip twists under a turning body, so the foot keeps the way it landed (0: it holds the clip's twist, and turns with the body)";
    MoveLean, "move.lean", "Moving", "Leans into turns", "x", 0.0, 0.0, 2.0, "How far it leans into a turn against the lean its speed and turn take (1: as a person leans). Off by default: laid on the clip, a lean let long turns slip off their path (29 Oct); a lean that comes from where the feet land is still to do";
    MoveRamp, "move.ramp", "Moving", "Gets going in", "s", 0.6, 0.1, 3.0, "Seconds to come up to speed from standing, or to slow to a stop";
    MovePasses, "move.passes", "Moving", "Solver passes", "", 0.0, 0.0, 15.0, "Extra solver passes while it moves on its clip (the pins steer it)";
    MoveRounds, "move.rounds", "Moving", "Muscle rounds", "", 3.0, 1.0, 3.0, "While it moves on its clip: the most times a solver pass solves the whole body again for the muscles that reach their strength and let go (1 is a fifth cheaper, but children and light bodies let go of their walk in turns, 29 Oct)";

    // ---- for checking the body itself
    Statue, "debug.statue", "Checks", "Statue", "", 0.0, 0.0, 1.0, "Holds the standing pose with no balance at all (a statue on its feet): for checking the muscles";
}

#[derive(Clone)]
pub struct Params {
    pub v: [f32; COUNT],
}

impl Default for Params {
    fn default() -> Self {
        let mut v = [0.0; COUNT];
        for (i, d) in DEFS.iter().enumerate() {
            v[i] = d.def;
        }
        Params { v }
    }
}

impl Params {
    #[inline]
    pub fn get(&self, p: P) -> f32 {
        self.v[p as usize]
    }
    pub fn set_key(&mut self, key: &str, value: f32) -> bool {
        match DEFS.iter().position(|d| d.key == key) {
            Some(i) => {
                self.v[i] = value.clamp(DEFS[i].min, DEFS[i].max);
                true
            }
            None => false,
        }
    }
    pub fn get_key(&self, key: &str) -> Option<f32> {
        DEFS.iter().position(|d| d.key == key).map(|i| self.v[i])
    }
}

/// the table as JSON, for a page's sliders: [{key, group, label, unit, def, min, max, doc}, ...]
pub fn json() -> String {
    let esc = |s: &str| s.replace('\\', "\\\\").replace('"', "\\\"");
    let mut s = String::from("[");
    for (i, d) in DEFS.iter().enumerate() {
        if i > 0 {
            s.push(',');
        }
        s.push_str(&format!(
            "{{\"key\":\"{}\",\"group\":\"{}\",\"label\":\"{}\",\"unit\":\"{}\",\"def\":{},\"min\":{},\"max\":{},\"doc\":\"{}\"}}",
            d.key, d.group, esc(d.label), d.unit, d.def, d.min, d.max, esc(d.doc)
        ));
    }
    s.push(']');
    s
}
