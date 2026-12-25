// What a person does past walking, where the page has the moves kit (tools/npc/mocap/bake.mjs, clips.kit.bin; Kobina, 2 Dec
// 2026: "we need crouching, squatting ... the old man walking is funny ... a forward jump, and jumps+dives from higher
// ground ... climbing obstacles+ladders+walls"): crouching and squatting, old people's gaits (slow, shuffling, with a
// stick, with a walking frame), a jump forward, down or into a dive and roll, vaults fitted to the obstacle that is
// there, up onto one, up a wall or a ladder.
//
// The kit is in Anim and is None where nobody asked for it (Quality.gameMoves,
// src/workers/game.worker.ts `mocap`), and then nothing here runs.
//
// How a captured move is fitted to the world: an act's frames stand in place, its travel is a root track beside them (z
// ahead, x left). Where it starts in the clip is where the clip's distance to its obstacle is the real one; its height
// comes in as the last foot leaves the ground and goes out as the first comes back (the bake's `lv`), so a real height a
// little off the captured one moves the whole body by the difference while nothing but the hands touches; those are put
// on the real top by IK (`reach`) while the clip has them there, and no foot goes into the ground or the top. What is
// left over (a few centimetres, a turn) fades out over the first of it.
//
// Cost: per person doing one of these, one or two clip samples and up to two arm solves a step; a jump press casts up to
// about 45 rays once. Nothing allocated.
use super::*;

// the kit's clips, in mocap.json's order (src/game/moves.ts KIT: kept in step)
pub const CROUCH_IDLE: usize = 0;
pub const CROUCH_WALK: usize = 1;
pub const SQUAT_IN: usize = 3;
pub const SQUAT_IDLE: usize = 4;
pub const SQUAT_IDLE_F: usize = 5;
pub const SQUAT_OUT: usize = 6;
pub const OLD_WALK: usize = 7;
pub const OLD_SHUFFLE: usize = 8;
pub const OLD_IDLE: usize = 9;
pub const CANE_WALK: usize = 10;
pub const CANE_IDLE: usize = 11;
pub const JUMP_FWD: usize = 12;
pub const JUMP_RUN: usize = 13;
pub const JUMP_DOWN: usize = 14;
pub const DIVE_ROLL: usize = 15;
pub const VAULT_LOW: usize = 16; // walk, stand, run
pub const VAULT_MID: usize = 19;
pub const VAULT_HIGH: usize = 22;
pub const VAULT_KONG: usize = 25;
pub const VAULT_DIVE: usize = 26;
pub const VAULT_WIDE: usize = 27; // walk, run
pub const CLIMB_ON: usize = 29;
pub const WALL_UP: usize = 30;
pub const LADDER_CLIMB: usize = 31;
pub const N: usize = 35;

/// floats a clip in set_kit: its place in the game's clips (-1 none), its length (frames), kind (0 loop, 1 act, 2 leap),
/// the obstacle's height, near and far edge, the four level frames, the left hand's and right hand's frames on it (-1
/// none), the air's, the drop, 1 for one that ends up on top, the frames the last foot leaves the ground and the first
/// comes back, the metres it carries, where its root track starts in the tracks (-1 none)
pub const ACT_REC: usize = 22;

#[derive(Clone, Copy)]
pub struct Act {
    pub clip: usize,
    pub len: f32,
    kind: u8,
    h: f32,
    z0: f32,
    z1: f32,
    lv: [f32; 4],
    hands: [[f32; 2]; 2],
    air: [f32; 2],
    up: bool,
    foot: [f32; 2],
    stride: f32,
    root: i32,
}

/// something to climb: its foot on the ground, the way one faces climbing it (the records' heading), how far it leans (rad
/// from upright), how high its top is over its foot, and how far over its foot the rungs start
#[derive(Clone, Copy)]
pub struct Ladder {
    pub at: Vector,
    pub dir: f32,
    pub lean: f32,
    pub h: f32,
}

pub struct Kit {
    acts: [Option<Act>; N],
    roots: Vec<f32>,
    pub ladders: Vec<Ladder>,
}

impl Kit {
    pub fn new(recs: &[f32], roots: &[f32], clips: usize) -> Kit {
        let mut acts = [None; N];
        for (a, c) in acts.iter_mut().zip(recs.chunks_exact(ACT_REC)) {
            if c[0] < 0.0 || c[0] as usize >= clips {
                continue;
            }
            *a = Some(Act {
                clip: c[0] as usize, len: c[1].max(2.0), kind: c[2] as u8, h: c[3], z0: c[4], z1: c[5], lv: [c[6], c[7], c[8], c[9]],
                hands: [[c[10], c[11]], [c[12], c[13]]], air: [c[14], c[15]], up: c[17] > 0.5, foot: [c[18], c[19]], stride: c[20], root: c[21] as i32,
            });
        }
        Kit { acts, roots: roots.to_vec(), ladders: Vec::with_capacity(8) }
    }

    pub fn act(&self, id: usize) -> Option<&Act> {
        self.acts.get(id).and_then(|a| a.as_ref())
    }

    /// where an act's body is at frame `f` (x left, y up, z ahead)
    fn root(&self, a: &Act, f: f32) -> Vector {
        if a.root < 0 {
            return Vector::ZERO;
        }
        let f = f.clamp(0.0, a.len - 1.0);
        let i = f as usize;
        let j = (i + 1).min(a.len as usize - 1);
        let at = |k: usize| {
            let o = a.root as usize + k * 3;
            Vector::new(self.roots[o], self.roots[o + 1], self.roots[o + 2])
        };
        at(i).lerp(at(j), f - i as f32)
    }
}

fn smooth(x: f32) -> f32 {
    let x = x.clamp(0.0, 1.0);
    x * x * (3.0 - 2.0 * x)
}
/// the way along the ground a heading faces
fn way(h: f32) -> Vector {
    Vector::new(h.sin(), 0.0, h.cos())
}
/// a hand's turn from its fingers' way and its palm's
fn laid(f: Vector, p: Vector) -> Rotation {
    let p = (p - f * f.dot(p)).normalize();
    Rotation::from_mat3(&Mat3::from_cols(f, p, f.cross(p)))
}

/// the shorter way round from `a` to `b`
fn turn_to(a: f32, b: f32) -> f32 {
    (b - a + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI
}

/// What was found ahead: how far its face is (m, from the body's middle), the way square into it, its top over the ground
/// stood on, how deep it is (m), the ground past it (over the ground stood on), and whether there is room over it
#[derive(Clone, Copy, Debug)]
struct Ob {
    dist: f32,
    dir: Vector,
    h: f32,
    depth: f32,
    y1: f32,
}

/// an act being done
#[derive(Clone, Copy)]
pub struct ActRun {
    id: usize,
    /// how far through (frames) and how fast (1: as captured; below 0: backwards)
    f: f32,
    rate: f32,
    dir: f32,
    /// where its root track's start is (physics, on the ground), and what is left to fade of where it really started
    at: Vector,
    off: Vector,
    t: f32,
    off_t: f32,
    /// how much faster than the clip it came (m/s), fading out with `off`
    dv: f32,
    /// the real obstacle: its height, how much deeper it is than the captured one, the ground past it
    h: f32,
    dz: f32,
    y1: f32,
    ob: bool,
    /// where each hand goes on it
    hand: [Option<Vector>; 2],
    /// backwards down off a ladder's top: which, taken hold of at its end
    ladder: Option<usize>,
}

/// a jump
#[derive(Clone, Copy)]
pub struct LeapRun {
    /// the clip it goes up and through the air by, and the one it comes down by
    id: usize,
    land: usize,
    /// 0 gathering, 1 in the air, 2 landed
    phase: u8,
    f: f32,
    dir: f32,
    /// along the ground (m/s)
    v: f32,
    vy: f32,
    t: f32,
    u: f32,
    /// the fastest it fell
    fall: f32,
}

/// up or down a ladder (kind 0) or a wall (1; 2: the edge within reach, pulled up onto it)
#[derive(Clone, Copy)]
pub struct ClimbRun {
    kind: u8,
    /// its foot on the plane climbed, the way faced, how far it leans, its height, and how high the body is up it
    at: Vector,
    dir: f32,
    lean: f32,
    h: f32,
    y: f32,
    /// the height the clip's cycles count from
    y0: f32,
    off: Vector,
    t: f32,
    /// the way last asked for, and what that meant: up (1) or down (-1), which stands while it is still asked for (the camera
    /// swinging round behind does not turn it over)
    want: Vector,
    ask: f32,
}

#[derive(Clone, Copy)]
pub enum Doing {
    None,
    Act(ActRun),
    Leap(LeapRun),
    Climb(ClimbRun),
    /// squatting: going down (0), down (1), getting up (2), and the frame
    Squat(u8, f32),
    /// a clip shown (the page's browser): which, its frame, its rate, where it started
    Show(usize, f32, f32, Vector),
}

/// how old a person walks: 0 as everyone, 1 slow, 2 a shuffle, 3 with a stick, 4 with a walking frame
pub const STYLES: u8 = 5;

pub struct Traverse {
    pub style: u8,
    pub crouch: bool,
    crouch_w: f32,
    crouch_phase: f32,
    crouch_idle: f32,
    pub doing: Doing,
    /// running or walking up to what it will vault or climb: what (an act, or a climb's kind + 100), the way, how far off it
    /// starts, and for how long yet (s)
    pend: Option<(usize, Vector, f32, f32)>,
    from: Local,
    blend: f32,
    blend_t: f32,
    /// the last the obstacle probe found (the page's read-out)
    pub found: [f32; 5],
    /// how much of the legs is its own (no planting of the feet where they stand)
    pub own: f32,
}

impl Traverse {
    pub fn new() -> Traverse {
        Traverse { style: 0, crouch: false, crouch_w: 0.0, crouch_phase: 0.0, crouch_idle: 0.0, doing: Doing::None, pend: None, from: Local::default(), blend: 1.0, blend_t: 0.2,
            found: [-1.0; 5], own: 0.0 }
    }
    /// it has the whole body and moves it itself (an act, a climb, a clip shown)
    pub fn whole(&self) -> bool {
        matches!(self.doing, Doing::Act(_) | Doing::Climb(_) | Doing::Show(..))
    }
    pub fn leaping(&self) -> bool {
        matches!(self.doing, Doing::Leap(_))
    }
    /// going up to what it is about to vault or climb (no foot is put on that as if it were a kerb)
    pub fn nearing(&self) -> bool {
        self.pend.is_some()
    }
    /// what it is doing, for a read-out: 0 nothing, 1 an act, 2 gathering to jump, 3 in the air, 4 landing, 5 up a ladder, 6 up
    /// a wall, 7 pulling up, 8 squatting, 9 shown, 10 crouched, 11 on the way to an obstacle; and which clip, its frame
    pub fn state(&self) -> (i32, i32, f32) {
        match self.doing {
            Doing::Act(r) => (1, r.id as i32, r.f),
            Doing::Leap(l) => (2 + l.phase as i32, if l.phase == 2 { l.land } else { l.id } as i32, l.f),
            Doing::Climb(c) => (5 + c.kind as i32, if c.kind == 0 { LADDER_CLIMB } else { WALL_UP } as i32, c.y),
            Doing::Squat(p, f) => (8, p as i32, f),
            Doing::Show(id, f, _, _) => (9, id as i32, f),
            Doing::None => if self.pend.is_some() { (11, self.pend.unwrap().0 as i32, 0.0) } else if self.crouch { (10, -1, 0.0) } else { (0, -1, 0.0) },
        }
    }
    pub fn shift(&mut self, d: Vector) {
        match &mut self.doing {
            Doing::Act(r) => {
                r.at += d;
                for h in r.hand.iter_mut().flatten() {
                    *h += d;
                }
            }
            Doing::Climb(c) => c.at += d,
            Doing::Show(_, _, _, at) => *at += d,
            _ => {}
        }
    }
}

/// the frame of squatIn as low as a crouch
const SQUAT_FROM: f32 = 25.0;
/// seconds an act's pose takes over from what came before
const IN_T: f32 = 0.16;
/// the capsule's half height crouched (it stands 1.8 m: 1.25)
const CROUCH_HALF: f32 = 0.33;
/// crouched, no faster than this; each old style's pace (m/s)
const CROUCH_V: f32 = 1.25;
const STYLE_V: [f32; 5] = [9.0, 0.42, 0.28, 0.62, 0.32];
/// (a pend of its own: a low obstacle jumped over at a run), and how far over it the jump's top is (m)
const HURDLE: usize = 200;
/// frames a running jump gathers for
const RUN_GATHER: f32 = 5.0;
/// how much of its speed a running jump keeps as it comes down and runs on
const RUN_ON: f32 = 0.78;
const HURDLE_UP: f32 = 0.16;
/// the highest obstacle vaulted, climbed straight onto, pulled up onto, looked for at all (m; the highest climbed: tune.rs foot.climbWall)
const VAULT_MAX: f32 = 1.12;
const ON_MAX: f32 = 1.2;
const PULL_MAX: f32 = 2.55;
const WALL_MAX: f32 = 6.5;
/// climbing: how fast up a ladder and a wall (m/s), how far the body keeps from the rungs and from a wall, how far the
/// ladder's capture leans (rad), the rungs' spacing (m) and where the hands hold it in a cycle
const LADDER_V: f32 = 0.62;
const WALL_V: f32 = 0.75;
const PULL_V: f32 = 1.3;
const LADDER_GAP: f32 = 0.21;
const WALL_GAP: f32 = 0.42;
const LADDER_PITCH: f32 = 0.244;
pub const RUNG: f32 = 0.27;
pub const RUNG0: f32 = 0.30;
/// a wall's edge is climbed over from this far under it, and held from this far under it
const OVER: f32 = 0.78;
const EDGE: f32 = 2.05;
/// how high over the feet the shoulders are on a wall (m), and how far the chest leans in over its edge by the time it is climbed over (rad)
const SHOULDER: f32 = 1.75;
const EDGE_LEAN: f32 = 1.0;
/// the frame of climbOn its hands are on the top and its feet off the ground
const ON_FROM: f32 = 17.0;
/// a walking frame's grips ahead of the body: how far apart, how high, how far on (m)
pub const FRAME: [f32; 3] = [0.27, 0.84, 0.36];

impl Character {
    fn start(&mut self, d: Doing, blend: f32) {
        // (the pose it is drawn in now, about the way it faces)
        let mut l = self.local;
        l.rot[HIPS] = (Rotation::from_rotation_y(self.heading).inverse() * Rotation::from_rotation_y(self.yaw) * l.rot[HIPS]).normalize();
        self.trav.from = l;
        self.trav.blend = 0.0;
        self.trav.blend_t = blend;
        self.trav.doing = d;
        self.trav.pend = None;
        self.ease = 0.0;
        self.leap = None;
        self.land = -1.0;
        self.crawl = false;
    }

    /// back to the clips' own, going at `v`
    fn finish(&mut self, v: Vector) {
        self.trav.doing = Doing::None;
        self.vel = v;
        self.pace = Vector::new(v.x, 0.0, v.z).length();
        self.grounded = true;
        self.ground_n = Vector::Y;
        self.air = 0.0;
        self.fall_v = 0.0;
        self.lift = 0.0;
        self.perch = 0.0;
        self.jumped = false;
        self.ik_w = 0.0;
        self.ease_from();
    }

    /// whatever it was doing dropped (knocked over, seated)
    pub fn trav_stop(&mut self) {
        self.trav.doing = Doing::None;
        self.trav.pend = None;
        self.trav.crouch = false;
        self.trav.own = 0.0;
    }

    /// `l` as its pose, taken over from the one it was in
    fn pose(&mut self, l: &Local) {
        self.trav.blend += DT;
        let w = smooth(self.trav.blend / self.trav.blend_t.max(0.01));
        self.local = if w >= 1.0 { *l } else {
            let mut f = self.trav.from;
            blend(&mut f, l, w);
            f
        };
    }

    fn filter<'a>(&self) -> QueryFilter<'a> {
        QueryFilter::default().exclude_rigid_body(self.body).exclude_sensors().groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP))
    }

    /// the ground's height at (x, z) looking down from `top`, at most `deep` under it
    fn ground_at(&self, ph: &Phys, x: f32, z: f32, top: f32, deep: f32) -> Option<f32> {
        ph.w.cast_ray(&Ray::new(Vector::new(x, top, z), -Vector::Y), deep, true, self.filter()).map(|(_, t)| top - t)
    }

    /// what is in front, `dir` along the ground, within `reach`
    fn probe(&self, ph: &Phys, dir: Vector, reach: f32) -> Option<Ob> {
        let f = self.filter();
        let y0 = self.pos.y;
        let mut near: Option<(f32, Vector, ColliderHandle)> = None;
        // (past the point where the round ends of two of a guard rail's spans meet, a ray straight on slips between them)
        let aside = Vector::new(dir.z, 0.0, -dir.x) * 0.12;
        for off in [Vector::ZERO, aside, -aside] {
            // (close enough together that a guard rail's beam, 15 to 20 cm through, never lies between two of them)
            for k in [0.3, 0.38, 0.46, 0.54, 0.62, 0.7, 0.78, 0.86, 0.94, 1.02, 1.1, 1.25, 1.7] {
                let r = Ray::new(self.pos + off + Vector::new(0.0, k, 0.0), dir);
                if let Some((c, h)) = ph.w.cast_ray_and_get_normal(&r, reach, true, f) {
                    if h.normal.y.abs() < 0.5 && h.time_of_impact > 0.01 && near.is_none_or(|(d, _, _)| h.time_of_impact < d - 0.02) {
                        near = Some((h.time_of_impact, h.normal, c));
                    }
                }
            }
            if near.is_some() {
                break;
            }
        }
        // a guard rail's span (statics.rs PRIM_RAIL): its line, top and depth are its own, not the round shape's where it is met
        if let Some((c, r)) = near.and_then(|n| ph.w.colliders.get(n.2)).and_then(|c| c.shape().as_capsule().map(|s| (c, s.radius))) {
            let along = c.rotation() * Vector::X;
            if along.y.abs() < 0.3 && (c.rotation() * Vector::Y).y > 0.9 && c.shape().as_capsule().is_some_and(|s| s.segment.a.y == s.segment.b.y) {
                let across = Vector::new(-along.z, 0.0, along.x).normalize_or(dir);
                let into = if across.dot(dir) < 0.0 { -across } else { across };
                if into.dot(dir) <= 0.6 {
                    return None;
                }
                let mid = (c.translation() - self.pos).dot(into);
                let (dist, h) = ((mid - r).max(0.0), c.translation().y + r - y0);
                let past = self.pos + dir * ((mid + r + 0.45) / into.dot(dir));
                let y1 = self.ground_at(ph, past.x, past.z, y0 + h + 0.5, h + 4.5).unwrap_or(y0 - 4.0) - y0;
                return Some(Ob { dist, dir: into, h, depth: 2.0 * r, y1 });
            }
        }
        let (hit, n, _) = near?;
        // (square into its face, where it is met more or less head on)
        let sq = Vector::new(-n.x, 0.0, -n.z).normalize_or(dir);
        let into = if sq.dot(dir) > 0.6 { sq } else { return None };
        let face = self.pos + dir * hit;
        let dist = (face - self.pos).dot(into);
        let top_of = |s: f32, from: f32, deep: f32| {
            let p = face + into * s;
            self.ground_at(ph, p.x, p.z, from, deep)
        };
        let ceil = ph.w.cast_ray(&Ray::new(self.pos + Vector::new(0.0, 1.6, 0.0), Vector::Y), WALL_MAX + 1.0, true, f).map(|(_, t)| 1.6 + t - 0.05).unwrap_or(WALL_MAX + 1.0);
        let top = top_of(0.08, y0 + ceil.min(WALL_MAX + 1.0), WALL_MAX + 2.0)?;
        let h = top - y0;
        if h < 0.25 || h > WALL_MAX {
            return Some(Ob { dist, dir: into, h, depth: 99.0, y1: h });
        }
        // how deep it is, and the ground past it
        let mut depth = 99.0;
        let mut y1 = h;
        let mut s = 0.15;
        while s < 2.2 {
            let g = top_of(s, top + 0.5, h + 4.0).unwrap_or(y0 - 4.0);
            if g < top - 0.22 {
                depth = s - 0.03;
                y1 = top_of(s + 0.45, top + 0.5, h + 4.0).unwrap_or(y0 - 4.0) - y0;
                break;
            }
            if g > top + 0.5 {
                break;
            }
            s += 0.06;
        }
        Some(Ob { dist, dir: into, h, depth, y1 })
    }

    /// Space with the kit: up a ladder, over or onto what is ahead, off an edge, or a jump forward. `want`: the velocity
    /// asked for.
    pub fn spring(&mut self, ph: &Phys, anim: &Anim, want: Vector) {
        let Some(kit) = anim.kit.as_ref() else { return };
        if let Doing::Climb(c) = self.trav.doing {
            // (let go)
            let back = way(c.dir) * -0.6;
            self.finish(back);
            self.grounded = false;
            return;
        }
        if let Doing::Squat(..) = self.trav.doing {
            self.trav.doing = Doing::Squat(2, 0.0);
            return;
        }
        if self.state != State::Animated || !self.grounded || self.lift > 0.0 || !matches!(self.trav.doing, Doing::None) || self.gesture.as_ref().is_some_and(|g| g.mv.whole) {
            return;
        }
        if self.crawl || self.trav.crouch {
            self.crawl = false;
            self.stand(ph);
            return;
        }
        let flat = Vector::new(self.vel.x, 0.0, self.vel.z);
        let speed = flat.length();
        let dir = if want.length() > 0.2 { want.normalize() } else { way(self.heading) };
        // a ladder by them: up it from its foot, down it from its top
        for (k, l) in kit.ladders.iter().enumerate() {
            let d = self.pos - l.at;
            let w = way(l.dir);
            let (a, s) = (d.dot(w), (d - w * d.dot(w)) * Vector::new(1.0, 0.0, 1.0));
            if s.length() < 0.7 && d.y.abs() < 0.5 && a > -1.3 && a < 0.3 && w.dot(dir) > 0.2 {
                let y = 0.0;
                let mut c = ClimbRun { kind: 0, at: l.at, dir: l.dir, lean: l.lean, h: l.h, y, y0: 0.0, off: Vector::ZERO, t: 0.0, want: Vector::ZERO, ask: 0.0 };
                c.y0 = RUNG0 - 0.05;
                c.off = self.pos - self.climb_at(&c);
                self.start(Doing::Climb(c), 0.3);
                return;
            }
            let top = a - l.h * l.lean.tan();
            if s.length() < 0.8 && (d.y - l.h).abs() < 0.5 && top > -0.2 && top < 1.1 && w.dot(dir) < -0.2 {
                self.down_ladder(kit, k);
                return;
            }
        }
        // what is ahead
        let ob = self.probe(ph, dir, 2.4 + speed * 0.9);
        self.trav.found = ob.map(|o| [o.dist, o.h, o.depth, o.y1, 0.0]).unwrap_or([-1.0; 5]);
        if let Some(o) = ob {
            if let Some(id) = self.choose(kit, &o, speed) {
                self.trav.pend = Some((id, o.dir, o.dist, o.dist / 1.4 + 0.8));
                if self.try_pend(ph, anim) || self.trav.pend.is_some() {
                    return;
                }
            }
        }
        self.leap_off(ph, kit, dir, speed, false);
    }

    /// X with the kit: a dive, over what is ahead, off an edge or along the ground, into a roll
    pub fn dive(&mut self, ph: &Phys, anim: &Anim, want: Vector) {
        let Some(kit) = anim.kit.as_ref() else { return };
        if self.state != State::Animated || !self.grounded || self.lift > 0.0 || !matches!(self.trav.doing, Doing::None) || self.crawl || self.trav.crouch {
            return;
        }
        let speed = Vector::new(self.vel.x, 0.0, self.vel.z).length();
        let dir = if want.length() > 0.2 { want.normalize() } else { way(self.heading) };
        if let Some(o) = self.probe(ph, dir, 2.4 + speed * 0.9) {
            if o.h > 0.5 && o.h < VAULT_MAX && o.depth < 0.9 && kit.act(VAULT_DIVE).is_some() {
                self.trav.pend = Some((VAULT_DIVE, o.dir, o.dist, o.dist / 1.4 + 0.8));
                if self.try_pend(ph, anim) || self.trav.pend.is_some() {
                    return;
                }
            }
        }
        self.leap_off(ph, kit, dir, speed, true);
    }

    /// the act or climb (its kind + 100) an obstacle is met with, going at `speed`
    fn choose(&self, kit: &Kit, o: &Ob, speed: f32) -> Option<usize> {
        if o.h < 0.3 || o.h > get(T::ClimbWall).min(WALL_MAX) {
            return None;
        }
        // (over: a drop of more than a metre past it is not vaulted blind)
        if o.h <= VAULT_MAX && o.depth < 1.15 && o.y1 > -1.0 && o.y1 < o.h - 0.2 {
            // (standing some way off it: walked up to)
            let pace = if speed < 0.8 && o.dist < kit.act(VAULT_LOW + 1).map(|a| a.z0).unwrap_or(0.4) + 0.5 { 1 } else if speed < 2.2 { 0 } else { 2 };
            // (running, a low one is jumped, and a middling one gone over as a higher: their own were captured at a trot)
            if speed > 3.0 && o.h < 0.54 && o.depth < 0.7 && o.y1.abs() < 0.3 {
                return Some(HURDLE);
            }
            let wide = o.depth > 0.75 && o.h > 0.7;
            let id = if o.h < 0.53 { VAULT_LOW + pace }
                else if o.h < 0.72 && (pace < 2 || speed < 4.0) { VAULT_MID + pace }
                else if (o.h < 0.91 && !wide) || pace == 1 { if pace == 2 && speed > 4.2 && (self.idle_phase * 8.0) as u32 & 1 == 1 { VAULT_KONG } else { VAULT_HIGH + pace } }
                else if pace == 2 { VAULT_WIDE + 1 } else { VAULT_WIDE };
            if let Some(a) = kit.act(id) {
                if o.depth - (a.z1 - a.z0) < 0.6 {
                    return Some(id);
                }
            }
        }
        if o.h < 0.5 && o.depth > 1.0 {
            return None;
        }
        if o.h <= ON_MAX {
            return Some(CLIMB_ON);
        }
        Some(if o.h <= PULL_MAX { 102 } else { 101 })
    }

    /// what it is going up to, started if it is near enough; false when it is not (yet)
    fn try_pend(&mut self, ph: &Phys, anim: &Anim) -> bool {
        let Some(kit) = anim.kit.as_ref() else { return false };
        let Some((id, dir, _, _)) = self.trav.pend else { return false };
        let speed = Vector::new(self.vel.x, 0.0, self.vel.z).length();
        let Some(o) = self.probe(ph, dir, 2.6 + speed * 1.2) else { return false };
        if let Some(p) = self.trav.pend.as_mut() {
            p.2 = o.dist;
        }
        if id == HURDLE {
            // (off the ground so its top is over the obstacle's middle)
            let g = get(T::Gravity);
            let vy = (2.0 * g * (o.h + HURDLE_UP)).sqrt();
            if o.dist > speed * (RUN_GATHER / 30.0 + vy / g) - o.depth * 0.5 {
                return false;
            }
            self.leap_off(ph, kit, o.dir, speed, false);
            if let Doing::Leap(l) = &mut self.trav.doing {
                l.vy = vy;
            }
            return true;
        }
        if id >= 100 {
            if o.dist > 0.75 {
                return false;
            }
            let at = self.pos + o.dir * o.dist;
            let mut c = ClimbRun { kind: (id - 100) as u8, at, dir: o.dir.x.atan2(o.dir.z), lean: 0.0, h: o.h, y: 0.0, y0: 0.0, off: Vector::ZERO, t: 0.0, want: Vector::ZERO, ask: 0.0 };
            c.off = self.pos - self.climb_at(&c);
            self.start(Doing::Climb(c), 0.28);
            return true;
        }
        let Some(a) = kit.act(id) else { self.trav.pend = None; return false };
        if o.dist > a.z0 {
            return false;
        }
        // the frame the clip is as far off its obstacle, no later than a moment before its last foot leaves
        let last = (a.foot[0] - 6.0).max(0.0);
        let mut f = 0.0;
        while f < last && a.z0 - kit.root(a, f + 1.0).z > o.dist {
            f += 1.0;
        }
        let d = o.dir;
        let root = kit.root(a, f);
        let heading = d.x.atan2(d.z);
        // (the obstacle's near edge where it is: the track's start that far back from it)
        let face = self.pos + d * o.dist;
        let side = Rotation::from_rotation_y(heading) * Vector::new(root.x, 0.0, 0.0);
        let at = Vector::new(face.x, self.pos.y, face.z) - d * a.z0 - side;
        // (as fast as it comes, as far as the clip can be hurried; the rest of its speed goes over the first of it)
        let v = (kit.root(a, a.foot[0]).z - root.z) * 30.0 / (a.foot[0] - f).max(1.0);
        let rate = if speed > 0.8 && v > 0.3 { (speed / v).clamp(0.85, 1.4) } else { 1.0 };
        let dv = if speed > 0.8 { (speed - (kit.root(a, f + 2.0).z - root.z) * 15.0 * rate).clamp(-1.0, 2.6) } else { 0.0 };
        let mut r = ActRun { id, f, rate, dir: heading, at, off: Vector::ZERO, t: 0.0, off_t: ((a.foot[0] - f) / 30.0 / rate).clamp(0.2, 0.6), dv, h: o.h,
            dz: if a.up { 0.0 } else { (o.depth - (a.z1 - a.z0)).clamp(-0.35, 0.6) }, y1: if a.up { o.h } else { o.y1 }, ob: true, hand: [None; 2], ladder: None };
        r.off = self.pos - self.act_at(kit, &r, f);
        self.start(Doing::Act(r), IN_T);
        true
    }

    /// where an act's body is at its frame `f` (what is left of where it started not counted)
    fn act_at(&self, kit: &Kit, r: &ActRun, f: f32) -> Vector {
        let Some(a) = kit.act(r.id) else { return r.at };
        let root = kit.root(a, f);
        let mut p = Vector::new(root.x, root.y, root.z);
        if r.ob {
            let up = smooth((f - a.lv[0]) / (a.lv[1] - a.lv[0]).max(1.0));
            p.y = if a.up { r.h * up } else {
                let down = smooth((f - a.lv[2]) / (a.lv[3] - a.lv[2]).max(1.0));
                r.h * up * (1.0 - down) + r.y1 * down
            };
            p.z += r.dz * smooth((f - a.lv[1]) / (a.lv[2] - a.lv[1]).max(1.0));
        }
        r.at + Rotation::from_rotation_y(r.dir) * p
    }

    /// where a climber's body is
    fn climb_at(&self, c: &ClimbRun) -> Vector {
        let gap = if c.kind == 0 { LADDER_GAP / c.lean.cos() } else { WALL_GAP };
        c.at + way(c.dir) * (c.y * c.lean.tan() - gap) + Vector::new(0.0, c.y, 0.0)
    }

    /// off a ladder's top backwards, onto it: climbOn's way, the other way round
    fn down_ladder(&mut self, kit: &Kit, k: usize) {
        let l = kit.ladders[k];
        let Some(a) = kit.act(CLIMB_ON) else { return };
        let w = way(l.dir);
        let face = l.at + w * (l.h * l.lean.tan());
        let mut r = ActRun { id: CLIMB_ON, f: 40.0, rate: -1.0, dir: l.dir, at: face - w * a.z0, off: Vector::ZERO, t: 0.0, off_t: 0.5, dv: 0.0, h: l.h, dz: 0.0, y1: l.h, ob: true, hand: [None; 2], ladder: Some(k) };
        r.off = self.pos - self.act_at(kit, &r, r.f);
        self.start(Doing::Act(r), 0.4);
    }

    /// a jump off the ground here
    fn leap_off(&mut self, ph: &Phys, kit: &Kit, dir: Vector, speed: f32, dive: bool) {
        // (an edge ahead: the ground a stride on is far down)
        let ahead = self.pos + dir * (0.9 + speed * 0.25);
        let g = self.ground_at(ph, ahead.x, ahead.z, self.pos.y + 0.6, 12.0).unwrap_or(self.pos.y - 12.0);
        let drop = self.pos.y - g;
        let run = speed > 2.0;
        let id = if dive { DIVE_ROLL } else if drop > 0.8 && !run { JUMP_DOWN } else if run { JUMP_RUN } else { JUMP_FWD };
        let Some(a) = kit.act(id) else { return };
        // (down off an edge: as hard as it takes to clear that from here)
        let mut edge = 0.0;
        if id == JUMP_DOWN {
            while edge < 1.5 {
                let p = self.pos + dir * edge;
                if self.ground_at(ph, p.x, p.z, self.pos.y + 0.6, 1.0).is_none() {
                    break;
                }
                edge += 0.12;
            }
        }
        let up = (1.4 + edge * 1.1).min(2.5);
        let (v, vy) = match id {
            DIVE_ROLL => (speed.max(2.9), if drop > 0.8 { 1.9 } else { 2.3 }),
            JUMP_DOWN => (((edge + 0.4) * get(T::Gravity) * 0.5 / up).clamp(1.4, 3.2).max(speed), up),
            JUMP_RUN => (speed.max(3.0), 3.1),
            _ => (if speed > 0.8 { speed.max(2.1) } else { 2.1 }, 2.7),
        };
        let gather = if dive { 11.0 } else if run { RUN_GATHER } else { 11.0 };
        let l = LeapRun { id, land: id, phase: 0, f: (a.air[0] - gather).max(0.0), dir: dir.x.atan2(dir.z), v, vy, t: 0.0, u: 0.0, fall: 0.0 };
        self.start(Doing::Leap(l), if dive { 0.24 } else if run { 0.1 } else { 0.14 });
    }

    /// Z with the kit: down into a crouch, from a crouch standing still into a squat, up again
    pub fn duck(&mut self, ph: &Phys) {
        if self.state != State::Animated {
            return;
        }
        match self.trav.doing {
            Doing::Squat(..) => self.trav.doing = Doing::Squat(2, 0.0),
            Doing::None if !self.trav.crouch => self.trav.crouch = self.grounded,
            Doing::None if self.pace < 0.2 => {
                self.trav.crouch = false;
                // (from where the squat's way down passes a crouch)
                self.start(Doing::Squat(0, SQUAT_FROM), 0.35);
            }
            Doing::None => self.stand(ph),
            _ => {}
        }
    }

    /// squatting or not (the page's buttons, someone else)
    pub fn squat(&mut self, on: bool) {
        if self.state != State::Animated {
            return;
        }
        match self.trav.doing {
            Doing::None if on => self.start(Doing::Squat(0, 0.0), 0.3),
            Doing::Squat(..) if !on => self.trav.doing = Doing::Squat(2, 0.0),
            _ => {}
        }
    }

    /// up from a crouch, where there is room
    pub fn stand(&mut self, ph: &Phys) {
        if self.trav.crouch {
            let r = Ray::new(self.pos + Vector::new(0.0, 1.0, 0.0), Vector::Y);
            if ph.w.cast_ray(&r, 0.9, true, self.filter()).is_none() {
                self.trav.crouch = false;
            }
        }
    }

    /// clip `id` shown where it stands (the page's browser): from frame `f`, at `rate` (0 held there); below 0 no more
    pub fn show(&mut self, anim: &Anim, id: i32, f: f32, rate: f32) {
        if self.state != State::Animated {
            return;
        }
        if id < 0 {
            if let Doing::Show(_, _, _, at) = self.trav.doing {
                self.pos = at;
                self.finish(Vector::ZERO);
            }
            return;
        }
        if anim.kit.as_ref().and_then(|k| k.act(id as usize)).is_none() {
            return;
        }
        let at = if let Doing::Show(_, _, _, at) = self.trav.doing { at } else { self.pos };
        self.start(Doing::Show(id as usize, f.max(0.0), rate, at), 0.0);
    }

    /// The gaits it goes by (an old person's own), the velocity asked of it as it can go and what the jump under way
    /// asks instead, and what that carries it by this step.
    pub(super) fn trav_want(&mut self, ph: &Phys, anim: &Anim, g: &Gaits, want: Vector) -> (Gaits, Vector, Vector) {
        let Some(kit) = anim.kit.as_ref() else { return (*g, want, Vector::ZERO) };
        let mut g = *g;
        let mut want = want;
        let set = |g: &mut Gaits, idle: usize, walk: usize| {
            if let (Some(i), Some(w)) = (kit.act(idle), kit.act(walk)) {
                g.idle = i.clip;
                g.moving = [w.clip; 4];
            }
        };
        match self.trav.style {
            1 => set(&mut g, OLD_IDLE, OLD_WALK),
            2 | 4 => set(&mut g, OLD_IDLE, OLD_SHUFFLE),
            3 => set(&mut g, CANE_IDLE, CANE_WALK),
            _ => {}
        }
        if self.trav.style > 0 {
            want = want.clamp_length_max(STYLE_V[self.trav.style.min(4) as usize]);
        }
        if self.trav.crouch {
            want = want.clamp_length_max(CROUCH_V);
        }
        let mut carry = Vector::ZERO;
        // up to what it is to vault or climb
        if let Some((id, dir, dist, t)) = self.trav.pend {
            let speed = Vector::new(self.vel.x, 0.0, self.vel.z).length();
            if t <= 0.0 || want.dot(dir) < -0.1 {
                self.trav.pend = None;
            } else {
                self.trav.pend = Some((id, dir, dist, t - DT));
                // (as fast as it goes, and slower as it nears one it takes slowly: at most what the clip comes in with)
                let (z0, v0) = match kit.act(id) {
                    _ if id == HURDLE => (0.0, 9.0),
                    Some(a) => (a.z0, (kit.root(a, a.foot[0]).z - kit.root(a, 0.0).z) * 30.0 / a.foot[0].max(1.0)),
                    None => (0.75, 1.0),
                };
                let most = v0 * 1.35 + 0.35 + 3.0 * (dist - z0).max(0.0);
                want = dir * speed.max(1.5).max(if want.dot(dir) > 0.0 { want.length() } else { 0.0 }).min(most);
                // (the probe is a few dozen rays: every other step)
                if ((t / DT) as u32) & 1 == 0 {
                    self.try_pend(ph, anim);
                }
            }
        }
        match self.trav.doing {
            Doing::Squat(p, f) => {
                // (asked to go: up first)
                if p < 2 && want.length() > 0.3 && f > 4.0 {
                    self.trav.doing = Doing::Squat(2, 0.0);
                }
                want = Vector::ZERO;
            }
            Doing::Leap(l) => {
                let d = way(l.dir);
                match l.phase {
                    0 => want = d * Vector::new(self.vel.x, 0.0, self.vel.z).length().min(l.v),
                    1 => want = d * l.v,
                    _ => {
                        if l.fall < 0.0 {
                            carry = d * (l.v * 0.8 * DT);
                        } else if let Some(a) = kit.act(l.land) {
                            let mut s = kit.root(a, l.f + 30.0 * DT) - kit.root(a, l.f);
                            // (run on out of: the capture was pulled up where it came down)
                            if l.land == JUMP_RUN && want.dot(d) > 0.3 {
                                s.z = s.z.max(l.v.min(want.length()) * RUN_ON * DT);
                            }
                            carry = Rotation::from_rotation_y(l.dir) * Vector::new(s.x, 0.0, s.z);
                        }
                        want = Vector::ZERO;
                    }
                }
            }
            _ => {}
        }
        (g, want, carry)
    }

    /// What it does over the pose the walk made: the jump, the squat, the crouch.
    pub(super) fn trav_pose(&mut self, ph: &Phys, anim: &Anim, asked: Vector, ground: f32) {
        let Some(kit) = anim.kit.as_ref() else { return };
        let mut own = 0.0f32;
        // crouched: its own standing and walking over the gaits'
        self.trav.crouch_w = (self.trav.crouch_w + if self.trav.crouch { 2.9 } else { -2.7 } * DT).clamp(0.0, 1.0);
        if self.trav.crouch_w > 0.0 {
            if let (Some(i), Some(w)) = (kit.act(CROUCH_IDLE), kit.act(CROUCH_WALK)) {
                self.trav.crouch_idle = (self.trav.crouch_idle + DT * 30.0 / i.len).fract();
                self.trav.crouch_phase = (self.trav.crouch_phase + DT * ground / w.stride.max(0.3)).fract();
                let mut l = Local::default();
                anim.sample(i.clip, self.trav.crouch_idle, &mut l);
                let k = smooth(self.pace / 0.6);
                if k > 0.0 {
                    let mut m = Local::default();
                    anim.sample(w.clip, self.trav.crouch_phase, &mut m);
                    blend(&mut l, &m, k);
                }
                let k = smooth(self.trav.crouch_w);
                blend(&mut self.local, &l, k);
                own = own.max(k);
            }
        }
        match self.trav.doing {
            Doing::Squat(p, f) => {
                let id = [SQUAT_IN, if self.variant & 1 == 1 { SQUAT_IDLE_F } else { SQUAT_IDLE }, SQUAT_OUT][p as usize];
                let Some(a) = kit.act(id) else { self.trav.doing = Doing::None; return };
                let mut l = Local::default();
                let f = f + 30.0 * DT;
                anim.sample(a.clip, if p == 1 { f / a.len } else { f.min(a.len - 1.0) / a.len }, &mut l);
                self.pose(&l);
                self.trav.doing = Doing::Squat(p, f);
                own = 1.0;
                if p == 0 && f >= a.len - 1.0 {
                    self.start(Doing::Squat(1, 0.0), 0.3);
                } else if p == 2 {
                    if f <= 30.0 * DT + 0.01 {
                        self.start(Doing::Squat(2, f), 0.25);
                    }
                    if f >= a.len - 1.0 {
                        self.trav.doing = Doing::None;
                        self.ease_from();
                    }
                }
            }
            Doing::Leap(mut l) => {
                own = 1.0;
                self.land = -1.0;
                let mut done = false;
                let mut p = Local::default();
                match l.phase {
                    0 => {
                        let Some(a) = kit.act(l.id) else { self.trav.doing = Doing::None; return };
                        l.f += 30.0 * DT;
                        anim.sample(a.clip, l.f.min(a.air[0]) / a.len, &mut p);
                        self.pose(&p);
                        self.heading += turn_to(self.heading, l.dir) * (14.0 * DT).min(1.0);
                        // (an edge comes before it is gathered: off it now)
                        let edge = {
                            let p = self.pos + way(l.dir) * (0.1 + self.vel.length() * 0.04);
                            self.ground_at(ph, p.x, p.z, self.pos.y + 0.6, 1.0).is_none()
                        };
                        if l.f >= a.air[0] || (edge && self.grounded) {
                            // off the ground
                            let d = way(l.dir);
                            self.vel = d * l.v + Vector::new(0.0, l.vy, 0.0);
                            self.lift = JUMP_LIFT;
                            self.grounded = false;
                            self.air = 0.0;
                            self.fall_v = 0.0;
                            self.perch = 0.0;
                            l.phase = 1;
                            l.t = 0.0;
                            if l.f < a.air[0] - 1.0 {
                                let keep = l;
                                self.start(Doing::Leap(keep), 0.2);
                            }
                        } else if !self.grounded && self.air > 0.1 {
                            // (walked off something as it gathered)
                            l.phase = 1;
                        }
                    }
                    1 => {
                        let Some(a) = kit.act(l.id) else { self.trav.doing = Doing::None; return };
                        l.t += DT;
                        l.fall = l.fall.max(-self.vel.y);
                        // how long until it comes down: the ground under where it is going, by its fall
                        let g = get(T::Gravity);
                        let vy = self.vel.y;
                        let p0 = self.pos + way(l.dir) * (l.v * 0.2);
                        let gy = self.ground_at(ph, p0.x, p0.z, self.pos.y + 0.5, 30.0).unwrap_or(self.pos.y - 30.0);
                        let left = (vy + (vy * vy + 2.0 * g * (self.pos.y - gy).max(0.0)).sqrt()) / g;
                        l.u = l.u.max(l.t / (l.t + left).max(0.05)).min(1.0);
                        // (a long fall keeps the middle of the jump, its landing's reach for the ground at the end)
                        let u = if l.t + left > 0.9 { let k = ((l.t + left - left.min(0.25)) / (l.t + left)).max(0.5); if l.u < k { l.u / k * 0.6 } else { 0.6 + (l.u - k) / (1.0 - k) * 0.4 } } else { l.u };
                        l.f = a.air[0] + (a.air[1] - a.air[0]) * u;
                        anim.sample(a.clip, l.f / a.len, &mut p);
                        self.pose(&p);
                        if self.grounded && l.t > 0.1 {
                            // down: by its own landing; from high up, a deep one, or rolled out of when it was going
                            let h = l.fall;
                            l.land = if l.id == DIVE_ROLL { DIVE_ROLL } else if h > 5.4 && l.v > 2.6 && kit.act(DIVE_ROLL).is_some() { DIVE_ROLL }
                                else if h > 4.6 && kit.act(JUMP_DOWN).is_some() { JUMP_DOWN } else { l.id };
                            let Some(b) = kit.act(l.land) else { self.trav.doing = Doing::None; return };
                            l.f = b.air[1];
                            l.phase = 2;
                            l.t = 0.0;
                            l.fall = 0.0;
                            // (feet first, the roll comes out of the knees' bend: below)
                            if l.land == DIVE_ROLL && l.id != DIVE_ROLL {
                                if let Some(d) = kit.act(JUMP_DOWN) {
                                    l.land = JUMP_DOWN;
                                    l.f = d.air[1];
                                    l.fall = -1.0;
                                }
                            }
                            let keep = l;
                            self.start(Doing::Leap(keep), if l.land == l.id { 0.06 } else { 0.14 });
                            self.vel = Vector::ZERO;
                        }
                    }
                    _ => {
                        let Some(a) = kit.act(l.land) else { self.trav.doing = Doing::None; return };
                        l.t += DT;
                        l.f += 30.0 * DT;
                        anim.sample(a.clip, l.f.min(a.len - 1.0) / a.len, &mut p);
                        self.pose(&p);
                        if l.fall < 0.0 && l.t > 0.15 {
                            if let Some(b) = kit.act(DIVE_ROLL) {
                                l.land = DIVE_ROLL;
                                l.f = b.air[1] - 1.0;
                                l.fall = 0.0;
                                let keep = l;
                                self.start(Doing::Leap(keep), 0.26);
                            }
                        }
                        let hold = match l.land { JUMP_RUN => 3.0, JUMP_FWD => 12.0, JUMP_DOWN => 17.0, _ => 1.0e3 };
                        done = l.f >= a.len - 1.0 || (l.f > a.air[1] + hold && asked.length() > 0.3);
                        if done {
                            let v = (kit.root(a, l.f.min(a.len - 1.0)) - kit.root(a, l.f.min(a.len - 1.0) - 3.0)) * 10.0;
                            self.trav.doing = Doing::None;
                            let on = if l.land == JUMP_RUN && asked.dot(way(l.dir)) > 0.3 { l.v.min(asked.length()) * RUN_ON } else { 0.0 };
                            let v = way(l.dir) * v.z.max(on);
                            self.vel = v;
                            self.pace = v.length();
                            self.ease_from();
                        }
                    }
                }
                if !done {
                    if let Doing::Leap(x) = &mut self.trav.doing {
                        if x.phase <= l.phase {
                            *x = l;
                        }
                    }
                }
            }
            _ => {}
        }
        self.trav.own = own;
    }

    /// An act, a climb or a clip shown: the whole body, moved by it.
    pub(super) fn travel(&mut self, ph: &mut Phys, anim: &Anim, g: &Gaits, want: Vector) {
        let Some(kit) = anim.kit.as_ref() else { return };
        self.trav.own = 1.0;
        self.air = 0.0;
        self.fall_v = 0.0;
        self.leap = None;
        self.land = -1.0;
        self.ik_w = 0.0;
        let was = self.pos;
        match self.trav.doing {
            Doing::Act(mut r) => {
                let Some(a) = kit.act(r.id).copied() else { self.trav.doing = Doing::None; return };
                r.f += 30.0 * DT * r.rate;
                r.t += DT;
                let s = (r.t / r.off_t).min(1.0);
                let at = self.act_at(kit, &r, r.f) + r.off * (1.0 - smooth(s)) + way(r.dir) * (r.dv * r.t * (1.0 - s) * (1.0 - s));
                let mut l = Local::default();
                anim.sample(a.clip, r.f.clamp(0.0, a.len - 1.0) / a.len, &mut l);
                self.pose(&l);
                self.heading += turn_to(self.heading, r.dir) * (14.0 * DT).min(1.0);
                self.place(ph, anim, at);
                self.act_hands(anim, kit, &a, &mut r);
                if r.ob {
                    self.act_feet(anim, g, &a, &r);
                }
                self.vel = (self.pos - was) / DT;
                self.trav.doing = Doing::Act(r);
                // its end: the clip's, or sooner once it is down and asked to go on
                let on = match () { _ if a.up => 42.0, _ if r.ob => a.foot[1] + if r.id == VAULT_DIVE { 34.0 } else { 7.0 }, _ => 1.0e3 };
                if r.rate < 0.0 {
                    if r.f <= ON_FROM {
                        if let Some(k) = r.ladder.filter(|&k| k < kit.ladders.len()) {
                            let l = kit.ladders[k];
                            // (hold of the rungs under the top)
                            let y = (l.h - OVER - 0.3).max(0.1);
                            let mut c = ClimbRun { kind: 0, at: l.at, dir: l.dir, lean: l.lean, h: l.h, y, y0: RUNG0 - 0.05, off: Vector::ZERO, t: 0.0, want: Vector::ZERO, ask: 0.0 };
                            c.off = self.pos - self.climb_at(&c);
                            self.start(Doing::Climb(c), 0.35);
                        } else {
                            self.finish(Vector::ZERO);
                        }
                    }
                } else if r.f >= a.len - 1.0 || (r.f > on && want.length() > 0.3) {
                    let f = r.f.min(a.len - 1.0);
                    let v = (kit.root(&a, f) - kit.root(&a, f - 3.0)).z * 10.0 * r.rate;
                    self.finish(way(r.dir) * v.max(0.0));
                }
            }
            Doing::Climb(mut c) => {
                c.t += DT;
                let id = if c.kind == 0 { LADDER_CLIMB } else { WALL_UP };
                let Some(a) = kit.act(id).copied() else { self.trav.doing = Doing::None; return };
                let d = way(c.dir);
                let s = want.dot(d);
                let same = c.ask != 0.0 && want.dot(c.want) > 0.9 * want.length() * c.want.length();
                let ask = if want.length() < 0.2 { 0.0 } else if same { c.ask } else if s.abs() > 0.25 * want.length() { s.signum() } else { 0.0 };
                c.ask = ask;
                c.want = want;
                let v = match c.kind { 0 => ask * LADDER_V, 1 => ask * WALL_V, _ => PULL_V * smooth(c.t / 0.25) };
                c.y = (c.y + if c.t > 0.2 { v * DT } else { 0.0 }).max(0.0);
                let rise = kit.root(&a, a.len - 1.0).y.max(0.2);
                // (hand over hand by how high it is; a wall no higher than the pull is one reach)
                let phase = ((c.y - c.y0) / rise).rem_euclid(1.0);
                let mut l = Local::default();
                if c.kind == 2 {
                    // (arms up on the edge, pushing off the wall)
                    anim.sample(a.clip, (10.0 + 18.0 * smooth(c.y / (c.h - OVER).max(0.2))) / a.len, &mut l);
                } else {
                    anim.sample(a.clip, phase * (a.len - 1.0) / a.len, &mut l);
                }
                // (the clip's own rise within its cycle is in its frames: out of the height, as root has it linear)
                let pitch = if c.kind == 0 { LADDER_PITCH - c.lean } else { 0.0 };
                if pitch.abs() > 0.001 {
                    let q = Rotation::from_rotation_x(-pitch);
                    l.rot[HIPS] = (q * l.rot[HIPS]).normalize();
                    l.hips = q * l.hips;
                }
                if c.kind != 0 {
                    // (his chest in over the edge as it comes below his shoulders, his face kept up: upright there, 42 cm off the wall for his knees,
                    // the hands were lifted up to 45 cm off the top, the arms being 52 cm long)
                    let lean = EDGE_LEAN * smooth((SHOULDER - (c.h - c.y)) / (SHOULDER - OVER));
                    l.rot[SPINE] = (Rotation::from_rotation_x(lean) * l.rot[SPINE]).normalize();
                    l.rot[NECK] = (Rotation::from_rotation_x(-0.6 * lean) * l.rot[NECK]).normalize();
                }
                self.pose(&l);
                self.heading += turn_to(self.heading, c.dir) * (12.0 * DT).min(1.0);
                let at = self.climb_at(&c) + c.off * (1.0 - smooth(c.t / 0.3));
                self.place(ph, anim, at);
                self.climb_limbs(&c, phase * (a.len - 1.0));
                self.vel = (self.pos - was) / DT;
                self.trav.doing = Doing::Climb(c);
                if c.y >= c.h - OVER && ask.max(if c.kind == 2 { 1.0 } else { 0.0 }) > 0.0 {
                    // over the top
                    if let Some(o) = kit.act(CLIMB_ON) {
                        let face = c.at + d * (c.h * c.lean.tan());
                        let mut r = ActRun { id: CLIMB_ON, f: ON_FROM, rate: 0.75, dir: c.dir, at: face - d * o.z0, off: Vector::ZERO, t: 0.0, off_t: 0.5, dv: 0.0, h: c.h, dz: 0.0, y1: c.h, ob: true, hand: [None; 2], ladder: None };
                        r.off = self.pos - self.act_at(kit, &r, ON_FROM);
                        self.start(Doing::Act(r), 0.34);
                    }
                } else if c.y <= 0.0 && ask < 0.0 && c.t > 0.4 {
                    self.pos = Vector::new(self.pos.x, c.at.y, self.pos.z);
                    self.finish(Vector::ZERO);
                }
            }
            Doing::Show(id, f, rate, at) => {
                let Some(a) = kit.act(id).copied() else { self.trav.doing = Doing::None; return };
                let f = (f + 30.0 * DT * rate).rem_euclid(a.len - if a.kind == 0 { 0.0 } else { 0.999 });
                let mut l = Local::default();
                anim.sample(a.clip, f / a.len, &mut l);
                self.pose(&l);
                let p = kit.root(&a, f);
                self.place(ph, anim, at + Rotation::from_rotation_y(self.heading) * p);
                self.trav.doing = Doing::Show(id, f, rate, at);
                self.vel = Vector::ZERO;
            }
            _ => {}
        }
    }

    /// drawn at `at` in the pose it has, its capsule with it
    fn place(&mut self, ph: &mut Phys, anim: &Anim, at: Vector) {
        self.pos = at;
        self.yaw = self.heading;
        self.root = at;
        self.foot_g = [at.y; 2];
        self.land_g = [at.y; 2];
        self.foot_at = [None; 2];
        anim.fk(&self.local, self.skel, &mut self.pose);
        if let Some(b) = ph.w.bodies.get_mut(self.body) {
            b.set_next_kinematic_translation(at + Vector::new(0.0, HALF + RADIUS, 0.0));
        }
    }

    /// an act's hands on the real top while the clip has them there
    fn act_hands(&mut self, anim: &Anim, kit: &Kit, a: &Act, r: &mut ActRun) {
        for k in 0..2 {
            let [w0, w1] = a.hands[k];
            if w0 < 0.0 || r.f < w0 - 5.0 || r.f > w1 + 5.0 {
                continue;
            }
            let bone = if k == 0 { HAND_L } else { HAND_R };
            let to = match r.hand[k] {
                Some(t) => t,
                None => {
                    // where the clip puts it as it takes hold, on the top that is there
                    let f = if r.rate > 0.0 { w0.max(r.f) } else { w1.min(r.f) };
                    let mut l = Local::default();
                    anim.sample(a.clip, f / a.len, &mut l);
                    let mut p = BonePose::default();
                    anim.fk(&l, self.skel, &mut p);
                    let up = smooth((f - a.lv[0]) / (a.lv[1] - a.lv[0]).max(1.0));
                    let over = (p.pos[bone].y + a.h * up - a.h).clamp(0.05, 0.12);
                    let root = kit.root(a, f);
                    let x = root.x + p.pos[bone].x;
                    let z = (root.z + p.pos[bone].z).clamp(a.z0 + 0.05, a.z1 + r.dz - 0.05);
                    let t = r.at + Rotation::from_rotation_y(r.dir) * Vector::new(x, r.h + over, z);
                    r.hand[k] = Some(t);
                    t
                }
            };
            let w = if r.f < w0 { (r.f - w0 + 5.0) / 5.0 } else if r.f > w1 { (w1 + 5.0 - r.f) / 5.0 } else { 1.0 };
            self.reach(k == 1, to, smooth(w));
        }
    }

    /// no foot in the ground or in the obstacle's top
    fn act_feet(&mut self, anim: &Anim, g: &Gaits, a: &Act, r: &ActRun) {
        let rest = self.stance(anim, g)[0].y;
        let d = way(r.dir);
        let turn = Rotation::from_rotation_y(self.yaw);
        for (right, foot) in [(false, FOOT_L), (true, FOOT_R)] {
            let p = self.root + turn * self.pose.pos[foot];
            // (the ball of the foot, which stands on a top's edge)
            let toe = p + turn * (self.pose.rot[foot] * Vector::new(0.0, -rest * 0.8, 0.1));
            let z = (toe - r.at).dot(d);
            let floor = r.at.y + if z < a.z0 { 0.0 } else if a.up || z < a.z1 + r.dz { r.h } else { r.y1 };
            let low = toe.y.min(p.y - rest);
            let dy = floor - low;
            if dy > 0.004 && dy < 0.16 {
                self.foot_to(right, p + Vector::new(0.0, dy, 0.0), 1.0);
            } else if dy >= 0.16 && z - a.z0 < 0.45 {
                // (under the top, inside the face it goes up: out in front of it)
                self.foot_to(right, p - d * (z - a.z0 + 0.05), 1.0);
            }
        }
    }

    /// a climber's hands on the rungs, or on the wall's edge
    fn climb_limbs(&mut self, c: &ClimbRun, f: f32) {
        let d = way(c.dir);
        let turn = Rotation::from_rotation_y(self.yaw);
        let side = Rotation::from_rotation_y(c.dir) * Vector::X;
        let fade = smooth((c.t - 0.1) / 0.25);
        if c.kind == 0 {
            // (which frames each hand holds still: tools/npc/mocap/bake.mjs ladderClimb)
            let ramp = |x: f32| smooth(x / 4.0);
            let hold = [if f < 18.0 { 1.0 - ramp(f - 14.0) } else { ramp(f - 36.0) }, if f < 10.0 { 0.0 } else if f < 14.0 { ramp(f - 10.0) } else { 1.0 - ramp(f - 43.0) }];
            for k in 0..2 {
                let bone = if k == 0 { HAND_L } else { HAND_R };
                let p = self.root + turn * self.pose.pos[bone];
                // the rung nearest the fingers (a hand's length over the wrist)
                let y = p.y + 0.06 - c.at.y;
                let n = ((y - RUNG0) / RUNG).round().max(0.0);
                let ry = (RUNG0 + RUNG * n).min(c.h + 0.6);
                let to = c.at + Vector::new(0.0, ry - 0.04, 0.0) + d * (ry * c.lean.tan() - 0.05) + side * if k == 0 { 0.19 } else { -0.19 };
                // (between rungs it keeps inside the ladder's sides)
                let lat = (p - c.at).dot(side);
                let free = p + side * (lat.clamp(-0.2, 0.2) - lat);
                self.reach(k == 1, free.lerp(to, hold[k]), fade);
                // (the hand over its rung: up and on, the palm to it)
                let out = if k == 0 { 1.0 } else { -1.0 };
                let face = Rotation::from_rotation_y(c.dir - self.yaw);
                let q = laid(face * Vector::new(-0.15 * out, 0.82, 0.55).normalize(), face * Vector::new(0.0, -0.5, 0.85)) * laid(-Vector::Y, -Vector::X * out).inverse();
                self.pose.rot[bone] = self.pose.rot[bone].slerp(q, 0.5 * fade).normalize();
            }
            return;
        }
        // the edge, once it is within reach
        let w = smooth((EDGE + 0.1 - (c.h - c.y)) / 0.25) * fade;
        if w > 0.0 {
            let face = c.at + Vector::new(0.0, c.h + 0.03, 0.0) + d * 0.04;
            for k in 0..2 {
                self.reach(k == 1, face + side * if k == 0 { 0.24 } else { -0.24 }, w);
                // (the palm flat on the top, its fingers on over it)
                let (bone, out) = if k == 0 { (HAND_L, 1.0) } else { (HAND_R, -1.0) };
                let face = Rotation::from_rotation_y(c.dir - self.yaw);
                let q = laid(face * Vector::new(-0.12 * out, -0.08, 1.0).normalize(), face * Vector::NEG_Y) * laid(-Vector::Y, -Vector::X * out).inverse();
                self.pose.rot[bone] = self.pose.rot[bone].slerp(q, 0.9 * w).normalize();
            }
        }
    }

    /// an old person's hands on their walking frame's grips (style 4), after the pose and its feet are made
    pub(super) fn frame_hands(&mut self) {
        if self.trav.style != 4 || !matches!(self.trav.doing, Doing::None) {
            return;
        }
        let turn = Rotation::from_rotation_y(self.yaw);
        for k in 0..2 {
            let to = self.root + turn * Vector::new(if k == 0 { FRAME[0] } else { -FRAME[0] }, FRAME[1], FRAME[2]);
            self.reach(k == 1, to, 1.0);
        }
    }

    /// the capsule's half height: less crouched
    pub(super) fn half(&self) -> f32 {
        if self.trav.crouch { CROUCH_HALF } else { HALF }
    }
}
