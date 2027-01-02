//! What floats and is ridden: a jet ski, a canoe under paddles or an outboard, the fishing boat (docs/research/water-play/PLAN.md, 2;
//! docs/worklog/water-ride-session.md). A craft is a rigid body in the game's world like a car; what a car's wheels are to it, her hull is
//! to her: each step it is cut into strips across her, each strip by the water as it stands there, and what is under water pushes back.
//!
//! - **Up**: what each strip pushes aside weighs so much, and pushes square to the water's own surface: so she rides up a swell, leans on
//!   its side, slides down its face and is thrown forward by it, and more people or water in her set her deeper, all with no rule for it.
//! - **Against going in**: a strip coming down on the water has to set a half round of it moving (its added mass, the wider the more), and so
//!   has each new piece of water she runs over with her bow up. One sum (Zarnick's strips of 1978, D/Dt of the added mass times the way in)
//!   is the slam after a jump, the lift that puts a jet ski on top of the water, and the damping of her pitching.
//! - **Across**: the same sums sideways, with a flat plate's drag, a keel's or an outboard leg's lift. A bottom that is a V leans her into
//!   the turn she slides out of.
//! - **Along**: skin friction by how much of her is wet, and the wave she makes, with its hump at the speed of a wave of her length. Set so
//!   that she reaches the top speed her kind's table gives her with the push it gives her.
//! - **Added mass** is more than her own (a canoe's is four times hers), so she is not pushed by forces alone: they are solved with it, and
//!   with the damping, for the way she speeds up (two small sums: heave with pitch, sway with yaw), which holds at any wave.
//!
//! Her numbers are craft's (accra_sea::craft_table), her axes are the vehicles' (x ahead, y up, z right; her model's floor line at 0).
//!
//! Cost: 12 strips and, every second step, ten looks at the water's height; no allocation after she is made (examples/boat.rs times it).
use crate::water::At;
use crate::world::{groups, Phys, DT, G_ALL, G_GROUND, G_VEHICLE};
use accra_sea::craft_table::{self as table, By, Kind};
use rapier3d::prelude::*;

pub const RHO: f32 = 1025.0;
const AIR: f32 = 1.2;
const PI: f32 = std::f32::consts::PI;
/// strips along her, places along her the water is asked for (each on her left and on her right), points up a strip's side
pub const STRIPS: usize = 12;
const ASKED: usize = 5;
const UP: usize = 5;
/// how far out of her middle the water is asked for, of half her beam
const ASIDE: f32 = 0.7;
/// people aboard who are weighed
pub const ABOARD: usize = 6;
/// a person (kg), and how high over what they sit on or stand on their weight is (m)
pub const PERSON: f32 = 72.0;
/// what a paddle laid flat on the water bears before it goes under (N m about her middle), and what one who sits idle bales out of her (m3/s)
const BRACE: f32 = 300.0;
const BALED: f32 = 0.002;
/// with nothing driving her: how long she glides on before the water holds her, and how soon it takes a slow way off her (s)
const GLIDES: f32 = 6.0;
const HELD: f32 = 5.0;
const NO_WATER: f32 = -1.0e4;

/// a strip across her: where along her, and her right side's outline from the keel up (z, y)
#[derive(Clone, Copy, Default)]
struct Strip { x: f32, side: [[f32; 2]; UP], half: f32, keel: f32, top: f32, all: f32 }

/// how fast sand under her takes a roll from her (1/s)
const SAND: f32 = 9.0;
/// how thick the rails are she lies on (m, half)
const RAIL: f32 = 0.06;
/// what of a strip is under water
#[derive(Clone, Copy, Default)]
struct Cut { area: f32, y: f32, z: f32, half: [f32; 2], tall: f32 }

/// what changes between the kinds beyond craft's table: how she handles
#[derive(Clone, Copy)]
pub struct Way {
    /// her inertia's arms, of her beam and her length
    pub roll: f32,
    pub along: f32,
    /// a keel or an outboard's leg: area (m2) and where along her (m), and how much of a rudder's push it takes with the helm over
    pub fin: f32,
    /// how fast the helm goes over, of its whole way (1/s)
    pub helm: f32,
    /// what her push loses at her top speed (a share of it)
    pub fades: f32,
    /// how much harder it pushes with her lying still than the table's push (a screw holds the most then)
    pub grips: f32,
    /// how much a V her bottom counts as (0 round)
    pub vee: f32,
    /// the wave she makes at its hump, of her weight
    pub hump: f32,
    /// how far her bow climbs that wave (rad)
    pub climbs: f32,
}
fn way(kind: u32) -> Way {
    match kind {
        table::JET => Way { roll: 0.3, along: 0.26, fin: 0.004, helm: 5.0, fades: 0.35, grips: 1.0, vee: 1.0, hump: 0.12, climbs: 0.11 },
        table::CANOE_SMALL => Way { roll: 0.36, along: 0.24, fin: 0.01, helm: 3.0, fades: 0.0, grips: 1.0, vee: 0.25, hump: 0.03, climbs: 0.015 },
        table::CANOE_LARGE => Way { roll: 0.36, along: 0.25, fin: 0.1, helm: 1.6, fades: 0.35, grips: 2.1, vee: 0.25, hump: 0.012, climbs: 0.045 },
        table::CANOE_LARGEST => Way { roll: 0.36, along: 0.25, fin: 0.12, helm: 1.3, fades: 0.35, grips: 2.1, vee: 0.25, hump: 0.012, climbs: 0.045 },
        table::FISHING_BOAT => Way { roll: 0.38, along: 0.26, fin: 0.9, helm: 0.5, fades: 0.3, grips: 1.0, vee: 0.4, hump: 0.032, climbs: 0.05 },
        _ => Way { roll: 0.36, along: 0.25, fin: 0.08, helm: 1.8, fades: 0.35, grips: 2.1, vee: 0.25, hump: 0.012, climbs: 0.045 },
    }
}

/// a jet ski's strake (m2, as a fin), and how hard she goes round with the bars right over (g)
const STRAKE: f32 = 0.05;
const CARVES: f32 = 1.05;

/// a paddle: which side it is on (-1 left, 1 right), how far through its stroke (0 .. 1; pulling to PULL, then back over the water), and
/// how hard it is in the water now (0 .. 1), which way it goes (-1: it pushes her back)
#[derive(Clone, Copy, Default)]
/// (`at`: how far through a stroke, below 0 while the blade is taken over her to the other side; `run`: how many strokes on this side)
pub struct Paddle { pub side: f32, pub at: f32, pub wet: f32, pub way: f32, pub going: bool, pub wide: f32, pub run: u32 }
/// the share of a stroke the blade is in the water, and how long a stroke takes (s), at ease and with Shift
pub const PULL: f32 = 0.46;
/// how long the blade takes over her to the other side, of a stroke, and how many strokes on one side while she goes straight
pub const OVER: f32 = 0.32;
const RUN: u32 = 4;
const STROKE: [f32; 2] = [1.5, 1.05];
/// a blade (m2), how it holds the water, and how fast it is drawn through it at its quickest (m/s), at ease and with Shift
const BLADE: f32 = 0.085;
const HOLDS: f32 = 1.3;
const DRAWN: [f32; 2] = [3.1, 3.9];
/// how fast a wide stroke goes across (m/s)
const SWEPT: f32 = 3.4;
/// the blade's place ahead of the hip as it goes in and as it comes out (m), and how far outside her side
const REACH: [f32; 2] = [0.62, -0.32];

/// how far her lines let her go from where she is made fast (m), and how far off she is no longer there at all
const SLACK: f32 = 0.12;
const ADRIFT: f32 = 6.0;

pub struct Boat {
    pub kind: u32,
    pub k: &'static Kind,
    pub way: Way,
    strips: [Strip; STRIPS],
    /// a strip's length, her weight's middle, her inertia about it
    dx: f32,
    com: Vector,
    inertia: Vector,
    /// what holds her back along: friction a square metre a second (N s2/m2) with her usual wet share
    skin: f32,
    wet_usual: f32,
    /// the room in her for water (m3), and how much of what she pushes aside is her own wood
    room: f32,
    /// the water as last asked for: its level at each place left and right, how fast that rises, the slope and the flow
    level: [[f32; 2]; ASKED],
    rises: [[f32; 2]; ASKED],
    flow: Vector,
    pub depth: f32,
    asked: u32,
    /// how far she has settled in the water with nothing driving her (0 to 1)
    rests: f32,
    /// each strip's added mass a metre last step, its left half and its right
    was: [[f32; 2]; STRIPS],
    /// which way she heads and how fast that turns (rad, rad/s, to the left), and the way she is held on
    heads: f32,
    turns: f32,
    course: Option<f32>,
    /// how hard the wind blows over her (m/s, east and south)
    pub wind: Vector,

    // ---- how she is driven
    /// the helm (-1 left .. 1 right) and the engine's push (-1 .. 1), as they have come round to what is asked
    pub helm: f32,
    pub engine: f32,
    /// her engine running (nobody at it, it idles down and stops)
    pub paddle: Paddle,
    pub hard: bool,
    /// who is aboard: where (hips, or the feet of who stands; her axes) and how heavy
    pub aboard: [(Vector, f32); ABOARD],
    /// the one who steers can lean their weight to hold her up (the jet ski's rider, a paddler)
    pub balanced: bool,
    /// nobody at the helm, whoever is aboard has left her going so far ahead (0: not)
    pub lash: f32,
    /// somebody pushes her along by hand (N, the way of it in the world)
    pub shove: Vector,
    /// where she lay as the page had her, made fast (the city's metres east and south, and the way her bow points): she stays there until her engine is asked for something, or she is pushed off
    pub berth: Option<([f64; 2], Vector)>,

    // ---- how she is
    /// water in her (m3)
    pub water: f32,
    /// the share of her strips that are wet; whether her screw is; how much of her weight the speed carries (0 .. 1)
    pub wet: f32,
    /// what of her skin is wet, of what is at rest with her usual crew
    pub skins: f32,
    pub screw_wet: bool,
    pub plane: f32,
    /// along her through the water (m/s), and across
    pub through: f32,
    pub slips: f32,
    /// the hardest she was brought up by the water of late (g over standing still), falling away in a third of a second; the way she
    /// was coming down at it (m/s)
    pub slam: f32,
    /// the same over a few hundredths of a second: what throws who rides her
    pub jolt: f32,
    /// somebody has just come to her helm (s left of it): they have hold of her before anything throws them
    pub new_to: f32,
    /// put where nothing is known of the water yet: held where she is until it is, this long at the most (s; craft_ride.rs craft_before)
    pub waits: f32,
    /// how much of her the ground bears (0 .. 1), and how fast she would go down without it (m/s, last step)
    pub beds: f32,
    falls: f32,
    pub in_air: f32,
    /// how long she has lain over past her side (s)
    pub over: f32,
}

/// a strip's part under the plane d(z, y) = d0 + dz z + dy y > 0
fn cut(s: &Strip, d0: f32, dz: f32, dy: f32) -> Cut {
    const N: usize = 2 * UP - 1;
    let mut p = [[0.0f32; 3]; N];
    let (mut low, mut high) = (f32::MAX, f32::MIN);
    for (k, q) in p.iter_mut().enumerate() {
        let [z, y] = if k < UP { s.side[k] } else { let m = s.side[N - k]; [-m[0], m[1]] };
        let d = d0 + dz * z + dy * y;
        *q = [z, y, d];
        low = low.min(d);
        high = high.max(d);
    }
    if high <= 0.0 { return Cut::default(); }
    // what is left of it under the plane, corner by corner
    let mut o = [[0.0f32; 2]; 2 * N];
    let mut n = 0;
    for k in 0..N {
        let (b, c) = (p[k], p[(k + 1) % N]);
        if b[2] > 0.0 { o[n] = [b[0], b[1]]; n += 1; }
        if (b[2] > 0.0) != (c[2] > 0.0) {
            let t = b[2] / (b[2] - c[2]);
            o[n] = [b[0] + (c[0] - b[0]) * t, b[1] + (c[1] - b[1]) * t];
            n += 1;
        }
    }
    let (mut a, mut mz, mut my) = (0.0f32, 0.0f32, 0.0f32);
    let (mut zl, mut zr, mut yl, mut yh) = (0.0f32, 0.0f32, f32::MAX, f32::MIN);
    let from = o[0];
    for k in 0..n {
        let q = o[k];
        (zl, zr, yl, yh) = (zl.min(q[0]), zr.max(q[0]), yl.min(q[1]), yh.max(q[1]));
        let m = o[(k + 1) % n];
        let c = (q[0] - from[0]) * (m[1] - from[1]) - (m[0] - from[0]) * (q[1] - from[1]);
        a += c;
        mz += c * (from[0] + q[0] + m[0]);
        my += c * (from[1] + q[1] + m[1]);
    }
    if a <= 1.0e-7 { return Cut::default(); }
    Cut { area: a * 0.5, z: mz / (3.0 * a), y: my / (3.0 * a), half: [-zl, zr], tall: yh - yl }
}

/// a wave's hump by her speed of a wave's as long as she is
fn hump(fn_: f32) -> f32 {
    let u = (fn_ - 0.5) / if fn_ < 0.5 { 0.14 } else { 0.3 };
    (-u * u).exp()
}

/// two sums in two unknowns: [a b; b d] x = r
fn two(a: f32, b: f32, d: f32, r: [f32; 2]) -> [f32; 2] {
    let det = (a * d - b * b).max(1.0e-3);
    [(d * r[0] - b * r[1]) / det, (a * r[1] - b * r[0]) / det]
}

impl Boat {
    pub fn new(kind: u32) -> Option<Boat> {
        let k = table::kind(kind)?;
        let way = way(kind);
        let dx = k.long / STRIPS as f32;
        let strips: [Strip; STRIPS] = std::array::from_fn(|i| {
            let x = k.long * 0.5 - (i as f32 + 0.5) * dx;
            let s = k.section(x);
            Strip {
                x, half: s.half, keel: s.keel, top: s.side, all: 0.0,
                // (closer together near the keel, where her sides go out fastest)
                side: std::array::from_fn(|j| {
                    let t = j as f32 / (UP - 1) as f32;
                    let y = s.keel + (s.side - s.keel) * t * t;
                    [if j == 0 { 0.0 } else { s.half * accra_sea::hull::wide(k.rail as f64, (y - 1.0e-3) as f64, s.keel as f64, s.side as f64) as f32 }, y]
                }),
            }
        });
        let mut strips = strips;
        for s in &mut strips { s.all = cut(s, 100.0, 0.0, 0.0).area; }
        let com = Vector::new(k.heavy[0], k.heavy[1], k.heavy[2]);
        let (r, l) = (k.beam * way.roll, k.long * way.along);
        let inertia = Vector::new(k.mass * r * r, k.mass * l * l, k.mass * l * l);
        let brim = k.displaces(9.0);
        let mut b = Boat {
            kind, k, way, strips, dx, com, inertia, skin: 0.0, wet_usual: 1.0,
            // (wood is a good half as heavy as water: what of her is wood takes no water in)
            room: if k.open { (brim - k.mass / 600.0).max(brim * 0.3) } else { 0.0 },
            level: [[NO_WATER; 2]; ASKED], rises: [[0.0; 2]; ASKED], flow: Vector::ZERO, depth: 0.0, asked: 0, rests: 0.0, was: [[0.0; 2]; STRIPS], wind: Vector::ZERO,
            waits: 0.0, beds: 0.0, falls: 0.0, helm: 0.0, engine: 0.0, paddle: Paddle { side: 1.0, ..Paddle::default() }, hard: false, aboard: [(Vector::ZERO, 0.0); ABOARD], balanced: false, lash: 0.0, shove: Vector::ZERO, berth: None, heads: 0.0, turns: 0.0, course: None, jolt: 0.0, new_to: 0.0,
            water: 0.0, wet: 0.0, skins: 0.0, screw_wet: false, plane: 0.0, through: 0.0, slips: 0.0, slam: 0.0, in_air: 0.0, over: 0.0,
        };
        // how much of her is wet at rest, and the friction that lets her go as fast as her table says and no faster
        b.wet_usual = b.strips.iter().map(|s| { let c = cut(s, k.water, 0.0, -1.0); c.half[0] + c.half[1] + 1.2 * c.tall }).sum::<f32>() * dx;
        let heavy = k.mass + k.crew as f32 * PERSON;
        if let Some(d) = &k.drive {
            let push = d.thrust * (1.0 - b.way.fades);
            let wave = heavy * 9.81 * b.way.hump * hump(d.top / (9.81 * k.long).sqrt());
            // (the ski runs on a third of herself at that speed, and pays for what carries her)
            let (wet, carried) = if kind == table::JET { (0.4, heavy * 9.81 * 0.07) } else { (1.0, 0.0) };
            b.skin = ((push - wave - carried).max(push * 0.3) / (d.top * d.top * wet)).max(0.1);
        } else {
            // (a paddled dugout: rough wood, 0.006 of the pressure)
            b.skin = 0.5 * RHO * 0.006 * b.wet_usual;
        }
        Some(b)
    }

    /// her body in the world, her floor line's middle at `at`, facing `yaw` (0 east, a turn to the left +)
    pub fn body(&self, ph: &mut Phys, at: Vector, yaw: f32) -> RigidBodyHandle {
        let k = self.k;
        let h = ph.w.bodies.insert(RigidBodyBuilder::dynamic().pose(Pose::from_parts(at, Rotation::from_rotation_y(yaw))).ccd_enabled(true).can_sleep(false)
            .additional_mass_properties(MassProperties::new(self.com, k.mass, self.inertia)).build());
        // what others and the shore strike: her outline, closed over the top
        // (and for the ground alone the same with her keel so much higher as she beds into the sand: the drawn ones on the beach lie so
        // (craft_table.rs `bed`), and one that stood on the edge of her keel seemed to hang over it, 25 Dec 2026)
        let bed = table::bed(self.kind);
        let outline = |up: f32| {
            let mut pts = [Vector::ZERO; 36];
            for (j, p) in pts.chunks_exact_mut(6).enumerate() {
                let s = self.k.section(k.long * (0.5 - j as f32 / 5.0));
                let mid = s.keel + (s.side - s.keel) * 0.35;
                let w = self.k.half_at(&s, mid).max(0.03);
                for (m, z) in [-1.0f32, 1.0].into_iter().enumerate() {
                    p[m * 3] = Vector::new(s.x, (s.keel + up).min(mid), z * w * 0.35);
                    p[m * 3 + 1] = Vector::new(s.x, mid, z * w);
                    p[m * 3 + 2] = Vector::new(s.x, s.side, z * s.half.max(0.03));
                }
            }
            pts
        };
        let part = |b: ColliderBuilder, with: u32| b.density(0.0).friction(0.45).restitution(0.05).collision_groups(groups(G_VEHICLE, with))
            .active_events(ActiveEvents::CONTACT_FORCE_EVENTS).contact_force_event_threshold(k.mass * 9.81 * 1.5).build();
        for (up, with) in [(0.0, G_ALL & !G_GROUND), (bed, G_GROUND)] {
            if let Some(c) = ColliderBuilder::convex_hull(&outline(up)) { ph.w.colliders.insert_with_parent(part(c, with), h, &mut ph.w.bodies); }
        }
        // a rail under each edge of her keel, for the ground alone: the outline's flat faces lost one side of it now and then on a beach's fall, sank
        // 3 cm there and were thrown up again, and the 17 m canoe rocked by five degrees for ever (examples/craft.rs)
        if self.k.open {
            let at = |t: f32, side: f32| { let s = self.k.section(k.long * t); let mid = s.keel + (s.side - s.keel) * 0.35; Vector::new(s.x, s.keel + bed + RAIL - 0.01, side * self.k.half_at(&s, mid) * 0.35) };
            for side in [-1.0f32, 1.0] {
                let c = ColliderBuilder::capsule_from_endpoints(at(-0.1, side), at(0.1, side), RAIL).density(0.0).friction(0.45).restitution(0.0).collision_groups(groups(G_VEHICLE, G_GROUND)).build();
                ph.w.colliders.insert_with_parent(c, h, &mut ph.w.bodies);
            }
        }
        h
    }

    /// The water as it stands about her, every second step: `level` its height at a place of the world (none: no water there), `at` all of it
    /// under her middle. Between, it goes on rising as it did.
    pub fn look(&mut self, pose: &Pose, ph: &Phys, level: &dyn Fn(f64, f64) -> Option<f32>, at: &dyn Fn(f64, f64) -> Option<At>) {
        self.asked += 1;
        if self.asked % 2 == 0 {
            for (l, r) in self.level.iter_mut().zip(&self.rises) { for s in 0..2 { if l[s] > NO_WATER { l[s] += r[s] * DT; } } }
            return;
        }
        let world = |v: Vector| { let p = pose.transform_point(v); (p.x as f64 + ph.ox, p.z as f64 - ph.oy) };
        let fresh = self.asked == 1;
        for i in 0..ASKED {
            let x = self.k.long * (0.5 - (i as f32 + 0.5) / ASKED as f32);
            for s in 0..2 {
                let z = (s as f32 * 2.0 - 1.0) * self.k.beam * 0.5 * ASIDE;
                let (wx, wz) = world(Vector::new(x, self.k.water, z));
                let now = level(wx, wz).unwrap_or(NO_WATER);
                // (what it stands at now less what it was thought to rise to)
                let was = self.level[i][s];
                self.rises[i][s] = if fresh || now <= NO_WATER || was <= NO_WATER { 0.0 } else {
                    // (`was` has gone on by one step of the two since it was asked)
                    let told = (now - was + self.rises[i][s] * DT) / (2.0 * DT);
                    (self.rises[i][s] * 0.5 + told * 0.5).clamp(-8.0, 8.0)
                };
                self.level[i][s] = now;
            }
        }
        if self.asked % 8 == 1 {
            let (wx, wz) = world(Vector::new(0.0, self.k.water, 0.0));
            let a = at(wx, wz);
            self.flow = a.map(|a| a.flow()).unwrap_or(Vector::ZERO);
            self.depth = a.map(|a| a.depth()).unwrap_or(0.0);
        }
    }
    /// the water's height over her middle; none: she stands on dry land
    pub fn level(&self) -> Option<f32> {
        let l = self.level[ASKED / 2];
        (l[0] > NO_WATER && l[1] > NO_WATER).then_some((l[0] + l[1]) * 0.5)
    }

    /// where the water stands against her, for who draws her: its height over her floor line at her middle, how that goes along her (towards her
    /// stern: her drawn model's x), across her (its z: her left) and how it bends along her (a metre a square metre), all in her model's own frame.
    /// Fitted to the ten places asked; dry land lies far under her
    pub fn line(&self, pose: &Pose) -> [f32; 4] {
        let up = pose.rotation * Vector::Y;
        if up.y < 0.25 { return if self.wet > 0.5 { [9.0, 0.0, 0.0, 0.0] } else { [-9.0, 0.0, 0.0, 0.0] }; }
        // (evenly spaced: the sums of a line, a bend and a lean come apart)
        let (mut n, mut y0, mut y1, mut y2, mut lean, mut x2, mut x4) = (0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32);
        let zs = self.k.beam * 0.5 * ASIDE;
        for i in 0..ASKED {
            let l = self.level[i];
            if l[0] <= NO_WATER || l[1] <= NO_WATER { return [-9.0, 0.0, 0.0, 0.0]; }
            let x = self.k.long * (0.5 - (i as f32 + 0.5) / ASKED as f32);
            let at = |s: usize, z: f32| (l[s] - pose.transform_point(Vector::new(x, 0.0, z)).y) / up.y;
            let (a, b) = (at(0, -zs), at(1, zs));
            let (m, u) = ((a + b) * 0.5, -x);
            n += 1.0;
            y0 += m;
            y1 += m * u;
            y2 += m * u * u;
            x2 += u * u;
            x4 += u * u * u * u;
            // (her model's z is her left)
            lean += (a - b) / (2.0 * zs);
        }
        let bend = (n * y2 - x2 * y0) / (n * x4 - x2 * x2);
        [(y0 - bend * x2) / n, y1 / x2, lean / n, bend]
    }

    /// how far what she is steered by is turned (rad): a tiller stands against her side before it is all the way over towards her middle, and is pushed out no
    /// further than an arm goes (it went through her planks with the hand on it, and the other way the shoulder went into the beam it hangs from, 25 Dec
    /// 2026; the push turns as far as ever)
    pub fn turned(&self) -> f32 {
        let Some(d) = self.k.drive.as_ref() else { return 0.0 };
        let by = self.helm * d.turns;
        let Some(h) = self.k.seats[0].hands[1].filter(|_| d.by == table::By::Tiller) else { return by };
        let arm = ((h[0] - d.pivot[0]).powi(2) + (h[2] - d.pivot[2]).powi(2)).sqrt();
        by.max(-0.2).min(((d.pivot[2] - self.k.section(h[0]).half - 0.06) / arm).clamp(0.0, 1.0).asin())
    }
    /// how far her push is turned (rad, right +), for her instruments; a paddled one: how hard she is being turned
    pub fn rudder(&self) -> f32 { self.helm * self.k.drive.as_ref().map_or(0.6, |d| d.pushes) }
    #[doc(hidden)]
    pub fn keels(&self) -> [(f32, f32); STRIPS] { std::array::from_fn(|i| (self.strips[i].x, self.strips[i].keel)) }

    /// Whether who rides her is thrown as she comes down: over with her once she is well past her side, off a jet ski by a landing that is crooked
    /// or on her nose (their weight goes on where she stops), and off a level one only when it is as hard as nobody holds. `up`, `nose`: the upward
    /// part of her own up and of her way ahead
    pub fn throws(&self, up: f32, nose: f32) -> bool {
        if self.new_to > 0.0 { return false; }
        if self.over > 0.25 { return true; }
        self.kind == table::JET && (self.jolt > 14.0 || self.jolt > 5.0 && (up < 0.78 || nose < -0.32) || self.jolt > 2.5 && up < 0.5)
    }

    /// what is asked of her this step: `throttle` and `brake` (0 .. 1: astern), `steer` (-1 .. 1), `hold`: she is held still in the water with
    /// the paddle, `somebody`: at the helm
    pub fn driven(&mut self, throttle: f32, brake: f32, steer: f32, hold: f32, somebody: bool) {
        let Some(d) = &self.k.drive else {
            self.stroke(throttle, brake, steer, hold, somebody);
            return;
        };
        let steer = if somebody { self.kept(steer.clamp(-1.0, 1.0), throttle) } else { self.helm * 0.985 };
        let rate = self.way.helm * DT * if steer.abs() < self.helm.abs() { 1.5 } else { 1.0 };
        self.helm += (steer - self.helm).clamp(-rate, rate);
        // (astern only once she has lost her way, as a car's S does)
        let back = if self.through < 1.5 { brake } else { 0.0 };
        let want = if !somebody { 0.0 } else if throttle > 0.02 { throttle } else { -back };
        let rate = DT / d.spools * if want.abs() < self.engine.abs() { 2.0 } else { 1.0 };
        self.engine += (want - self.engine).clamp(-rate, rate);
    }

    /// The hands of whoever steers, with nothing asked of them: they hold her on the way she goes, as anybody at a tiller does, against what the
    /// waves and the engine's own pull make of it. Let go of A or D and she is held on from where she has stopped turning.
    fn kept(&mut self, steer: f32, throttle: f32) -> f32 {
        if steer.abs() > 0.04 || throttle < 0.05 { self.course = None; return steer; }
        // (how much helm for how fast she swings and how far she is off: a long canoe answers slowly and is met early)
        let (swing, off_by) = if self.kind == table::JET { (0.45, 1.1) } else { (2.2, 2.6) };
        let Some(c) = self.course else {
            if self.turns.abs() < if self.kind == table::JET { 0.3 } else { 0.03 } { self.course = Some(self.heads); }
            return (self.turns * swing).clamp(-0.5, 0.5);
        };
        let off = (self.heads - c + PI).rem_euclid(PI * 2.0) - PI;
        // (thrown too far round to be brought back: this way, then)
        if off.abs() > 1.0 { self.course = None; }
        (self.turns * swing + off * off_by).clamp(-0.7, 0.7)
    }

    /// The paddle: W four strokes on one side and then on the other, or over at once to the side that brings her back on the way she went (a stroke a side,
    /// as it was, had the hands changing over every second and a half: nobody paddles so, 25 Dec 2026); A or D with it, all on the side that turns her that
    /// way; A or D alone, wide sweeps that turn her and hardly drive her; S the same backwards; Space holds the blade in the water, still.
    fn stroke(&mut self, throttle: f32, brake: f32, steer: f32, hold: f32, somebody: bool) {
        let hard = self.hard as usize;
        if steer.abs() > 0.25 || throttle < 0.1 || !somebody { self.course = None; }
        // (how far she is off the way she went, to her left)
        let off = (self.heads - *self.course.get_or_insert(self.heads) + PI).rem_euclid(PI * 2.0) - PI;
        if off.abs() > 1.0 { self.course = None; }
        let p = &mut self.paddle;
        let asked = somebody && (throttle > 0.1 || brake > 0.1 || steer.abs() > 0.25);
        if somebody && hold > 0.5 && !p.going {
            p.wet = (p.wet + DT * 4.0).min(1.0);
            p.at = PULL * 0.5;
            p.way = 0.0;
            if steer.abs() > 0.25 { p.side = steer.signum(); }
            return;
        }
        if !p.going {
            p.wet = (p.wet - DT * 5.0).max(0.0);
            if !asked || p.wet > 0.0 { if !somebody { p.at = 0.0; } return; }
            p.way = if brake > 0.1 && throttle < 0.1 { -1.0 } else { 1.0 };
            // (to go right she is pushed on her left)
            let was = p.side;
            p.side = if steer.abs() > 0.25 { -steer.signum() * p.way } else if p.way > 0.0 && off.abs() > 0.14 { -off.signum() } else if p.run >= RUN { -was } else { was };
            let over = p.side != was;
            p.run = if over { 1 } else { p.run + 1 };
            p.wide = if steer.abs() > 0.25 { if throttle > 0.1 || brake > 0.1 { 0.85 } else { 1.0 } } else { 0.0 };
            p.at = if over { -OVER } else { 0.0 };
            p.going = true;
        }
        p.at += DT / STROKE[hard];
        // (in quickly, out quickly)
        let t = p.at / PULL;
        p.wet = if t < 0.0 { 0.0 } else if t < 1.0 { (t * 6.0).min((1.0 - t) * 6.0).clamp(0.0, 1.0) } else { 0.0 };
        if p.at >= 1.0 { p.going = false; p.at = 0.0; }
    }
    /// where the blade is (her axes), for the seat of the paddler at `hip`
    pub fn blade(&self, hip: Vector) -> Vector {
        let p = &self.paddle;
        let t = (p.at / PULL).clamp(0.0, 1.0);
        let t = if p.way < 0.0 { 1.0 - t } else { t };
        let s = self.k.section(hip.x);
        // (a wide stroke is an arc, out from her side and back to it)
        let out = s.half.min(self.k.beam * 0.5) + 0.14 + p.wide * 0.55 * (t * PI).sin();
        Vector::new(hip.x + REACH[0] + (REACH[1] - REACH[0]) * t, self.k.water - 0.18, p.side * out)
    }

    /// One step: what the water, her engine or her paddle, the wind and the people in her do to her. `hip`: where who paddles sits.
    pub fn step(&mut self, ph: &mut Phys, body: RigidBodyHandle, g: f32, hip: Vector) {
        let Some(b) = ph.w.bodies.get_mut(body) else { return };
        let pose = *b.position();
        let q = pose.rotation;
        let k = self.k;
        let (ex, ey, ez) = (q * Vector::X, q * Vector::Y, q * Vector::Z);
        // (up, in her own axes)
        let up = Vector::new(ex.y, ey.y, ez.y);
        let lv = b.linvel();
        let av = b.angvel();
        let (u, v, w) = (lv.dot(ex), lv.dot(ey), lv.dot(ez));
        let (roll, yaw, pitch) = (av.dot(ex), av.dot(ey), av.dot(ez));
        let c = self.com;
        // (what has held her up beyond the water since the last step is the ground)
        self.beds += (((lv.y - self.falls) / (g * DT)).clamp(0.0, 1.0) - self.beds) * (DT / 0.08);
        let m = k.mass;
        let mut force = Vector::ZERO;
        let mut turn = Vector::ZERO;
        let push = |force: &mut Vector, turn: &mut Vector, at: Vector, f: Vector| { *force += f; *turn += (at - c).cross(f); };

        // ---- what is carried, and she herself: weight
        push(&mut force, &mut turn, c, -up * (m * g));
        let mut heavy = m;
        let (mut on_roll, mut on_pitch, mut on_yaw) = (0.0, 0.0, 0.0);
        for (at, kg) in self.aboard { if kg > 0.0 {
            push(&mut force, &mut turn, at, -up * (kg * g));
            let r = at - c;
            heavy += kg;
            on_roll += kg * (r.y * r.y + r.z * r.z);
            on_pitch += kg * (r.x * r.x + r.y * r.y);
            on_yaw += kg * (r.x * r.x + r.z * r.z);
        } }
        if self.water > 0.001 {
            // the water in her lies to the low side and the low end: it does not hold her up, it lays her over
            let full = (self.water / self.room).min(1.0);
            let low = |t: f32, most: f32| (t * 2.2).clamp(-1.0, 1.0) * most * (1.0 - full * 0.75);
            let at = Vector::new(low(-up.x / up.y.max(0.2), k.long * 0.3), k.floor + (k.deep - k.floor) * 0.5 * full, low(-up.z / up.y.max(0.2), k.beam * 0.3));
            push(&mut force, &mut turn, at, -up * (self.water * RHO * g));
            heavy += self.water * RHO;
        }

        // ---- the water, strip by strip
        let (fx, fz) = (self.flow.dot(ex), self.flow.dot(ez));
        let fast = u - fx;
        let mut cuts = [Cut::default(); STRIPS];
        let mut lev = [[0.0f32; 4]; STRIPS]; // level in her middle, its lean across and along, how fast it rises
        let span = k.beam * 0.5 * ASIDE;
        let gap = k.long / ASKED as f32;
        // (her own bow's wave, which she climbs as she comes near the speed of a wave of her length, and leaves behind once she planes)
        let own = { let f = fast / (g * k.long).sqrt(); let (t, o) = (((f - 0.3) / 0.3).clamp(0.0, 1.0), f / 1.5); self.way.climbs * t * t * (3.0 - 2.0 * t) / (1.0 + o * o * o * o) };
        for (i, s) in self.strips.iter().enumerate() {
            let a = ((0.5 - s.x / k.long) * ASKED as f32 - 0.5).clamp(0.0, ASKED as f32 - 1.001);
            let (j, t) = (a as usize, a.fract());
            let (l, n) = (self.level[j], self.level[j + 1]);
            if l[0].min(l[1]).min(n[0]).min(n[1]) <= NO_WATER { lev[i][0] = NO_WATER; continue; }
            let (l0, l1) = (l[0] + (n[0] - l[0]) * t, l[1] + (n[1] - l[1]) * t);
            let (r, o) = (self.rises[j], self.rises[j + 1]);
            let rise = ((r[0] + r[1]) * (1.0 - t) + (o[0] + o[1]) * t) * 0.5;
            let along = ((l[0] + l[1]) - (n[0] + n[1])) * 0.5 / gap + own;
            let across = (l1 - l0) / (2.0 * span);
            lev[i] = [(l0 + l1) * 0.5 + own * (s.x - c.x), across.clamp(-1.2, 1.2), along.clamp(-1.2, 1.2), rise];
            // (how deep a place of the strip is: d0 + dz z + dy y)
            cuts[i] = cut(s, lev[i][0] - pose.translation.y - up.x * s.x, lev[i][1] - up.z, -up.y);
        }
        // added mass a metre: down (each half), and across
        let down: [[f32; 2]; STRIPS] = std::array::from_fn(|i| cuts[i].half.map(|h| RHO * PI * 0.25 * h * h));
        let aside: [f32; STRIPS] = std::array::from_fn(|i| RHO * PI * 0.35 * cuts[i].tall * cuts[i].tall);
        // sums for the two solves: heave with pitch, sway with yaw, and roll
        let (mut a_h, mut a_hp, mut a_p) = (0.0f32, 0.0f32, 0.0f32);
        let (mut a_s, mut a_sy, mut a_y) = (0.0f32, 0.0f32, 0.0f32);
        let mut a_r = 0.0f32;
        let mut wetted = 0.0;
        let mut girth = 0.0;
        let mut lifts = 0.0;
        let ahead = fast.max(0.0);
        // (a jet ski's chines and strakes take hold high on her, about at the height of her weight: sliding does not trip her over)
        let strakes = self.kind == table::JET;
        let side_at = |y: f32| if strakes { c.y - 0.04 } else { y };
        for i in 0..STRIPS {
            let (s, cu) = (&self.strips[i], &cuts[i]);
            if cu.area <= 0.0 { self.was[i] = [0.0; 2]; continue; }
            wetted += 1.0;
            girth += (cu.half[0] + cu.half[1] + 1.2 * cu.tall) * self.dx;
            let [_, across, along, rise] = lev[i];
            let x = s.x - c.x;
            // held up, square to the water's own surface
            // (the wave she makes herself costs her what `hump` says, not this too)
            let f = Vector::new(up.x - (along - own), up.y, up.z - across) * (RHO * g * cu.area * self.dx);
            let at = Vector::new(s.x, cu.y, cu.z);
            push(&mut force, &mut turn, at, f);
            // how the water itself goes there: `rise` is what she sees of it as she runs over its slope
            let here = [u, w + roll * (cu.y - c.y) - yaw * x];
            let wy = rise - (here[0] - fx) * along - (here[1] - fz) * across;
            // into it: down and across, in her axes
            let vy = v + pitch * x - wy * up.y;
            let vz = here[1] - fz - wy * up.z;
            let fore = if i > 0 { down[i - 1] } else { [0.0; 2] };
            // (what of it is under more than the chop's touch, so that she does not ride on the tops at her best speed)
            let rises = if i > 0 { ((self.strips[i - 1].keel - s.keel) / self.dx - 0.12).clamp(0.0, 0.5) } else { 0.5 } * self.way.vee * ((cu.tall - 0.06) / 0.2).clamp(0.0, 1.0);
            // (gone under altogether there is no surface to run up on: she is only pushed through it)
            let open = ((s.all - cu.area) / (s.all * 0.35)).clamp(0.0, 1.0);
            for h in 0..2 {
                let half = cu.half[h];
                if half < 0.005 { self.was[i][h] = 0.0; continue; }
                let side = h as f32 * 2.0 - 1.0;
                let z = side * half * 0.5;
                let vee = ((cu.tall / half).min(0.7) * self.way.vee).min(0.6);
                // (her keel rising to her bow pushes the water down as she runs over it: what brings a bow that has gone in up again)
                let into = -(vy - roll * z) + side * vee * vz + ahead.min(15.0) * rises;
                let grows = ((down[i][h] - self.was[i][h]) / DT).max(0.0);
                self.was[i][h] = down[i][h];
                let run = ahead * (down[i][h] - fore[h]) / self.dx;
                let run = if run > 0.0 { run } else { run * -0.2 };
                let hold = if into > 0.0 { 0.55 * RHO * half * into } else { 0.2 * RHO * half * -into };
                let calm = 0.5 * RHO * half * (g * half).sqrt();
                // (her bow down, the water that runs along her hardly pulls her under)
                let bd = (grows + run) * if into > 0.0 { open } else { 0.15 * open } + hold + calm;
                let fy = bd * into * self.dx;
                if into > 0.0 { lifts += run * open * into * self.dx; }
                push(&mut force, &mut turn, Vector::new(s.x, side_at(s.keel + 0.5 * vee * half), z), Vector::new(0.0, fy, -side * vee * fy));
                let (ai, bi) = (down[i][h] * self.dx, bd * self.dx * DT);
                a_h += ai + bi;
                a_hp += (ai + bi) * x;
                a_p += (ai + bi) * x * x;
                a_r += bi * z * z + ai * z * z * 0.3;
                // (turning up as she runs, the water she stands on is flung down)
                let fq = ahead * down[i][h] * open * pitch * self.dx;
                push(&mut force, &mut turn, Vector::new(s.x, s.keel, z), Vector::new(0.0, fq, 0.0));
            }
            // across
            let fore = if i > 0 { aside[i - 1] } else { 0.0 };
            let run = ahead * (aside[i] - fore) / self.dx;
            // (what a V bottom throws aside is counted in its halves, above)
            let run = if run > 0.0 { run } else { run * 0.15 } * (1.0 - 0.85 * self.way.vee);
            let bs = (run + 0.45 * RHO * cu.tall * vz.abs() + 0.04 * RHO * cu.tall * (g * cu.tall).sqrt()).max(0.0);
            let fzs = -bs * vz * self.dx;
            push(&mut force, &mut turn, Vector::new(s.x, side_at(cu.y), 0.0), Vector::new(0.0, 0.0, fzs));
            let sum = (aside[i] + bs * DT) * self.dx;
            a_s += sum;
            a_sy -= sum * x;
            a_y += sum * x * x;
        }
        // (gone under with her deck, she is a wall going through the water)
        let sunk = (0..STRIPS).map(|i| ((cuts[i].area / self.strips[i].all - 0.8) / 0.2).clamp(0.0, 1.0)).sum::<f32>() / STRIPS as f32;
        let bluff = 0.5 * RHO * 0.35 * k.beam * k.deep * sunk;
        self.wet = wetted / STRIPS as f32;
        self.through = fast;
        self.slips = w - fz;
        self.plane += ((lifts / (heavy * g)).clamp(0.0, 1.0) - self.plane) * DT * 4.0;
        let up_right = up.y;

        // ---- along: friction by what is wet of her, and the wave she makes
        let share = girth / self.wet_usual;
        self.skins = share;
        let wave = heavy * g * self.way.hump * hump(fast.abs() / (g * k.long).sqrt()) * (1.0 - self.plane) * (self.wet * 1.5).min(1.0);
        let slow = (self.skin * share + bluff) * fast.abs() + wave / fast.abs().max(0.5);
        // (level with the water she lies in, not with her keel)
        push(&mut force, &mut turn, Vector::new(c.x, k.water * 0.4, 0.0), Vector::new(-slow * fast, 0.0, 0.0));
        // (left to herself the water she lies in holds her, by no more than a hundredth of her weight, four with nobody in her: the little that pitching and heaving push her along
        // would else take an empty craft off at a walk, 55 m in half a minute (25 Dec 2026). The wind and the surf still move her)
        let left = self.aboard.iter().all(|a| a.1 <= 0.0);
        let driven = self.engine != 0.0 || self.paddle.wet > 0.0 || self.shove != Vector::ZERO;
        self.rests = if driven { 0.0 } else if left { 1.0 } else { (self.rests + DT / GLIDES).min(1.0) };
        if self.rests > 0.0 {
            let (share, soon) = if left { (0.04, HELD * 0.4) } else { (0.012, HELD) };
            let most = heavy * g * share * self.wet;
            push(&mut force, &mut turn, Vector::new(c.x, k.water * 0.4, 0.0), Vector::new((-fast * heavy / soon).clamp(-most, most) * self.rests, 0.0, 0.0));
        }

        // ---- her keel, or her outboard's leg, and the helm
        let mut drag = slow;
        if let Some(d) = &k.drive {
            let at = Vector::new(d.screw[0], d.screw[1], d.screw[2]);
            // (a jet draws its water in through her bottom, ahead of the pump)
            let mouth = if d.by == By::Bars { Vector::new(at.x + 0.45, 0.02, 0.0) } else { at };
            let deep = self.deep_at(&pose, mouth);
            self.screw_wet = deep > 0.0;
            let turned = self.helm * d.pushes;
            if deep > 0.0 {
                let full = if self.engine >= 0.0 { d.thrust } else { d.astern };
                let gone = (self.way.grips - (self.way.grips - 1.0 + self.way.fades) * (fast * self.engine.signum() / d.top).max(-0.3)).max(0.0);
                let t = self.engine * full * gone;
                // (the wheel turns a rudder behind the screw, the bars and the tiller turn the push itself)
                let (sin, cos) = if d.by == By::Wheel { (0.0, 1.0) } else { turned.sin_cos() };
                push(&mut force, &mut turn, at, Vector::new(t * cos, 0.0, -t * sin));
                // (a leg turned in the stream, or a rudder with the screw's wash on it: no more of that than it can turn aside)
                let area = match d.by { By::Wheel => 0.55, By::Tiller => self.way.fin, By::Bars => 0.0 };
                let wash = if d.by == By::Wheel { 0.35 * t.max(0.0) * (2.0 * turned).sin() } else { 0.0 };
                let f = -0.5 * RHO * area * 2.4 * fast * fast.abs() * turned.sin() - wash;
                push(&mut force, &mut turn, at, Vector::new(0.0, 0.0, f));
            }
        }
        if self.way.fin > 0.0 && self.wet > 0.2 {
            let x = k.drive.as_ref().map_or(-k.long * 0.4, |d| d.screw[0]) - c.x;
            let vz = w - fz - yaw * x;
            let bf = 0.5 * RHO * self.way.fin * 2.4 * fast.abs();
            push(&mut force, &mut turn, Vector::new(x + c.x, k.water * 0.3, 0.0), Vector::new(0.0, 0.0, -bf * vz));
            a_s += bf * DT;
            a_sy -= bf * DT * x;
            a_y += bf * DT * x * x;
        }

        if strakes && self.wet > 0.15 && fast > 2.0 {
            // a jet ski carves: the chine and the strake she leans on hold her against sliding (as much as it takes of them), and her rider's
            // weight on the inner side brings her round with the jet. Without the jet there is nothing of it: she goes straight on.
            let bf = 0.5 * RHO * STRAKE * 2.4 * fast;
            push(&mut force, &mut turn, Vector::new(c.x, c.y, 0.0), Vector::new(0.0, 0.0, -bf * (w - fz)));
            a_s += bf * DT;
            let power = if self.screw_wet { (self.engine * 2.5).clamp(0.0, 1.0) } else { 0.0 };
            let want = -self.helm * (CARVES * g / fast.max(9.0)).min(1.15);
            turn.y += ((want - yaw) * self.helm.abs().min(0.5) * 2.0 * power * 2400.0).clamp(-1900.0, 1900.0);
        }

        // ---- the paddle
        let p = self.paddle;
        if k.drive.is_none() && p.wet > 0.0 {
            let at = self.blade(hip);
            if self.deep_at(&pose, at) > -0.1 {
                let t = (p.at / PULL).clamp(0.0, 1.0);
                // (the blade's own way, astern through the water, slow in and slow out)
                let drawn = p.way * DRAWN[self.hard as usize] * (t * PI).sin().max(0.35 * (p.way != 0.0) as u32 as f32);
                let r = at - c;
                // (a wide stroke is drawn in to her at the stern, pushed out from her at the bow: that is what turns her)
                let sweep = -p.side * p.wide * SWEPT * (t * PI).sin() * r.x.signum();
                let by = Vector::new(drawn - (fast + yaw * r.z), 0.0, sweep - (w - fz - yaw * r.x) * 0.5);
                // (a blade gives way no faster than the arms and the back behind it hold: 260 N, in a wide stroke with the whole body 380 N)
                let f = by * (0.5 * RHO * HOLDS * BLADE * by.length() * p.wet);
                let most = 260.0 + 120.0 * p.wide;
                let f = f * (most / f.length().max(most));
                push(&mut force, &mut turn, Vector::new(at.x, at.y + 0.25, at.z), f);
            }
        }

        // ---- the one who rides leans to hold her up, into the turn at speed
        if self.balanced && self.wet > 0.0 && up_right > 0.2 {
            let ski = self.kind == table::JET;
            // (as far as the turn throws her out, and a little as the bars go over)
            let bank = if ski { let t = (-yaw * fast / g).atan(); (self.helm * 0.15 * (fast / 9.0).clamp(0.0, 1.0) + t * 0.6).clamp(-0.6, 0.6) } else { 0.0 };
            // (her lean to the right is up.z less than none: her right side low)
            let lean = -up.z.atan2(up.y);
            let (most, k, d) = if ski { (PERSON * g * 0.8 + 110.0 * fast.abs(), 3200.0, 700.0) } else { (PERSON * g * 0.2, 1500.0, 320.0) };
            let tq = ((bank - lean) * k - roll * d).clamp(-most, most);
            // (and with nothing else to do the paddle lies flat on the water, on the side she goes down to: what an arm's length of it bears)
            let brace = if ski { 0.0 } else { (-lean * k - roll * d).clamp(-BRACE, BRACE) * self.rests };
            turn.x += if ski { tq } else { tq * 0.5 + brace };
        }
        // (in the air they can only shift themselves about on her: enough to come down the right way up, more or less)
        if self.balanced && self.kind == table::JET && self.in_air > 0.0 && up_right > 0.3 {
            turn.x += (up.z.atan2(up.y) * 900.0 - roll * 330.0).clamp(-700.0, 700.0);
            // (more than a body can: with 520 Nm a ski that ran up the back of a small wave at 67 km/h came down on the beach at 75 degrees, on her nose)
            turn.z += ((0.1 - ex.y) * 2000.0 - pitch * 900.0).clamp(-1500.0, 1500.0);
        }
        // (and with their knees and arms they take the worst of her bucking)
        if self.balanced && self.kind == table::JET && self.wet > 0.0 { turn.z -= pitch * 1100.0; }
        // ---- the wind on what stands out of the water, a hand at her side or her stern
        let blow = self.wind - lv;
        let (wx, wz) = (blow.dot(ex), blow.dot(ez));
        let side = k.long * (k.deep - k.draught()).max(0.2) * 0.8;
        push(&mut force, &mut turn, Vector::new(0.0, k.water + 0.3, 0.0), Vector::new(0.5 * AIR * 0.9 * side * 0.22 * wx * wx.abs(), 0.0, 0.5 * AIR * 1.0 * side * wz * wz.abs()));
        if self.shove != Vector::ZERO {
            let s = self.shove;
            push(&mut force, &mut turn, Vector::new(c.x, k.water, 0.0), Vector::new(s.dot(ex), s.dot(ey), s.dot(ez)));
        }

        // ---- solved with the water's mass and what it damps
        let (ix, iy, iz) = (self.inertia.x + on_roll, self.inertia.y + on_yaw, self.inertia.z + on_pitch);
        let along = force.x / (heavy * 1.05 + drag_mass(&mut drag));
        let [heave, pitches] = two(heavy + a_h, a_hp, iz + a_p, [force.y, turn.z]);
        let [sway, yaws] = two(heavy + a_s, a_sy, iy + a_y, [force.z, turn.y]);
        // (a round hull rolls on a floor for ever: sand gives way under her side and takes it from her)
        let rolls = turn.x / (ix * 1.15 + a_r) - roll * self.beds * SAND;
        // (she is brought up by the water, over what holds her when still)
        let g_up = (heave / g - 0.0).max(0.0);
        self.slam = (self.slam - DT * 9.0).max(0.0).max(if g_up > 1.2 { g_up } else { 0.0 });
        self.jolt += (g_up - self.jolt) * (DT / 0.03);
        self.new_to = (self.new_to - DT).max(0.0);
        (self.heads, self.turns) = ((-ex.z).atan2(ex.x), yaw);
        self.in_air = if self.wet == 0.0 { self.in_air + DT } else { 0.0 };
        self.over = if up_right < 0.35 { self.over + DT } else { 0.0 };
        let acc = ex * along + ey * heave + ez * sway;
        // (the world pulls her down by itself)
        b.apply_impulse((acc + Vector::Y * g) * (m * DT), true);
        self.falls = b.linvel().y - g * DT;
        let i = self.inertia;
        b.apply_torque_impulse((ex * (rolls * i.x) + ey * (yaws * i.y) + ez * (pitches * i.z)) * DT, true);

        // ---- water in over her side, and out of her
        if k.open {
            let mut comes = 0.0;
            for (i, s) in self.strips.iter().enumerate() {
                if lev[i][0] <= NO_WATER { continue; }
                for z in [-s.half, s.half] {
                    let d = lev[i][0] + lev[i][1] * z - (pose.translation.y + up.x * s.x + up.y * s.top + up.z * z);
                    if d > 0.0 { let d = d.min(0.8); comes += 0.6 * (2.0 * g * d).sqrt() * d * self.dx; }
                }
            }
            // (whoever has their hands free throws it out again)
            let out = if self.balanced { BALED * self.rests } else { 0.0 };
            self.water = (self.water + (comes - out) * DT).clamp(0.0, self.room);
        }
    }

    /// how deep a place of hers is under the water (m; less than none: over it)
    pub fn deep_at(&self, pose: &Pose, at: Vector) -> f32 {
        let a = ((0.5 - at.x / self.k.long) * ASKED as f32 - 0.5).clamp(0.0, ASKED as f32 - 1.001);
        let (j, t) = (a as usize, a.fract());
        let e = |s: usize| self.level[j][s] + (self.level[j + 1][s] - self.level[j][s]) * t;
        let s = (at.z / (self.k.beam * 0.5 * ASIDE) * 0.5 + 0.5).clamp(0.0, 1.0);
        e(0) + (e(1) - e(0)) * s - pose.transform_point(at).y
    }
    /// baled by whoever is in her, `litres` a second
    pub fn bale(&mut self, litres: f32) { self.water = (self.water - litres * 0.001 * DT).max(0.0); }
    /// Made fast where she lay: slack lines that let her ride the water and bring her back, never with a jerk. Gone once she goes by herself or by hand, or is somewhere else altogether
    pub fn lines(&mut self, ph: &mut Phys, body: RigidBodyHandle) {
        let Some((at, way)) = self.berth else { return };
        let (ox, oy) = (ph.ox, ph.oy);
        let b = &mut ph.w.bodies[body];
        let p = b.translation();
        let to = Vector::new((at[0] - ox - p.x as f64) as f32, 0.0, (at[1] + oy - p.z as f64) as f32);
        let far = to.length();
        if self.engine.abs() > 0.05 || self.shove.length() > 1.0 || far > ADRIFT { self.berth = None; return; }
        let ex = *b.rotation() * Vector::X;
        let off = ex.cross(way).y.atan2(ex.dot(way));
        let turn = ((off * 0.5).clamp(-0.25, 0.25) - b.angvel().y).clamp(-0.5, 0.5);
        b.apply_torque_impulse(Vector::Y * (turn * 2.0 * DT * b.mass() * self.k.long * self.k.long / 12.0), true);
        if far < SLACK { return; }
        let to = to / far;
        // (taut enough for a swell's push along her, which moves her a metre and more each way: a rope gives a hand or two)
        let f = (((far - SLACK) * 2.0).min(0.8) - b.linvel().dot(to)).clamp(0.0, 1.5) * 4.0 * b.mass();
        b.apply_impulse(to * (f * DT), true);
    }
    /// put back as she was made: dry, still, nobody at the helm
    pub fn reset(&mut self) {
        (self.water, self.helm, self.engine, self.slam, self.over, self.in_air, self.lash) = (0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
        self.paddle = Paddle { side: 1.0, ..Paddle::default() };
        self.was = [[0.0; 2]; STRIPS];
        self.asked = 0;
        self.rests = 0.0;
    }
}

/// friction taken as it will be at the step's end, not as it was
fn drag_mass(slow: &mut f32) -> f32 { *slow * DT }
