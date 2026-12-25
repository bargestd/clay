// A person's gesture (Kobina, 25 Oct 2026: "we'll need road rage animations: 1. drivers with humans (char and NPC)
// 2. human and humans"): a clip of the road-rage pack (tools/npc/rage_bake.mjs, added to the game's clips after the
// people's) played over what the person is doing. From the waist up (shouting, shaking a fist, pointing, arguing, a
// driver at the wheel) the legs keep walking or standing; whole (a shove, being shoved, a jump back) it is the whole
// pose, and a clip that carries the body (the jump back) moves the person along its path. It fades in and out, plays
// once or goes round for as long as it is asked, and the person turns to face what it is aimed at. Nothing allocated:
// a gesture is a few numbers in its person, the pose sampled into a pose on the stack.
use crate::anim::{nlerp, Anim, Local, CHEST, FARM_L, FARM_R, HAND_L, HAND_R, HEAD, NECK, SPINE, UARM_L, UARM_R};
use rapier3d::prelude::*;

/// the bones a gesture from the waist up takes; the hips and legs stay the walk's, the stand's or the seat's
const UPPER: [usize; 10] = [SPINE, CHEST, NECK, HEAD, UARM_L, FARM_L, HAND_L, UARM_R, FARM_R, HAND_R];
// The seconds a gesture fades in and out over (0.25), and how fast a person turns to face what they rage at (4 rad/s):
// tunables (tune.rs rage.fade, rage.turn).
use crate::tune::{get, T};

/// how a clip plays as a gesture (clips.game.json; the people's own clips play from the waist up, in place)
#[derive(Clone, Copy, Default)]
pub struct Move {
    pub whole: bool,
    pub seated: bool,
    /// a still pose, held this long (s); 0: a clip
    pub hold: f32,
    /// where it carries the body, at nine points through it (x the person's left, z ahead, m); all 0: nowhere
    pub path: [f32; 18],
}

#[derive(Clone, Copy)]
pub struct Gesture {
    /// the clip (the game's clip list: the people's, then the road-rage pack's), its length (s)
    pub clip: usize,
    len: f32,
    /// seconds into it, and for how long it plays
    pub t: f32,
    pub secs: f32,
    /// how it plays (its clip's Move)
    pub mv: Move,
    /// round again at its end (else held on its last frame until `secs`)
    pub round: bool,
    /// what it is aimed at (physics), if anything
    pub at: Option<Vector>,
    /// the person it is aimed at (a slot of the game's, -1: a place or nobody): `at` follows them, and it ends once
    /// they have walked or driven off (rage.rs rage_follow)
    pub who: i32,
    /// how long it takes to come in and to go (s)
    pub fade: [f32; 2],
}

impl Gesture {
    /// `clip` of `anim` for `secs` seconds (0: once, its own length; a pose: faded in, held, faded out)
    pub fn new(anim: &Anim, clip: usize, secs: f32, at: Option<Vector>) -> Gesture {
        let len = anim.clips.get(clip).map(|c| c.len.max(1) as f32 / 30.0).unwrap_or(1.0);
        let mv = anim.moves.get(clip).copied().unwrap_or_default();
        let natural = if mv.hold > 0.0 { mv.hold + 2.0 * get(T::Fade) } else { len };
        let secs = if secs > 0.0 { secs } else { natural };
        Gesture { clip, len, t: 0.0, secs, mv, round: mv.hold <= 0.0 && secs > len + 0.05, at, who: -1, fade: [get(T::Fade); 2] }
    }

    pub fn done(&self) -> bool {
        self.t >= self.secs
    }

    /// how much of it shows now: faded in at its start and out at its end
    pub fn weight(&self) -> f32 {
        let [a, b] = self.fade.map(|f| f.max(1e-3));
        ((self.t + 1e-3) / a).min((self.secs - self.t) / b).clamp(0.0, 1.0)
    }

    /// played `k` times as fast
    pub fn faster(mut self, k: f32) -> Gesture {
        (self.len, self.secs) = (self.len / k, self.secs / k);
        self
    }

    pub fn step(&mut self, dt: f32) {
        self.t += dt;
    }

    /// let it go now: faded out from where it is over the fade (at once if it was still fading in)
    pub fn stop(&mut self) {
        let w = self.weight();
        self.secs = self.secs.min(self.t + self.fade[1] * w);
        self.round = false;
    }

    /// Its pose over `l` (the person's own: their walk, stand or seat), `scratch` a pose to sample into. `upper`: from
    /// the waist up whatever the clip is (at the wheel).
    pub fn apply(&self, anim: &Anim, l: &mut Local, scratch: &mut Local, upper: bool) {
        let w = self.weight();
        if w <= 0.0 || anim.clips.get(self.clip).is_none() {
            return;
        }
        let phase = if self.round { self.t / self.len } else { (self.t / self.len).min(0.999) };
        anim.sample(self.clip, phase, scratch);
        if self.mv.whole && !upper {
            for b in 0..l.rot.len() {
                l.rot[b] = nlerp(l.rot[b], scratch.rot[b], w);
            }
            l.hips = l.hips.lerp(scratch.hips, w);
        } else {
            for &b in &UPPER {
                l.rot[b] = nlerp(l.rot[b], scratch.rot[b], w);
            }
        }
    }

    /// where its path has carried the body by `t` (model space: x left, z ahead)
    fn along(&self, t: f32) -> Vector {
        let f = (t / self.len).clamp(0.0, 1.0) * 8.0;
        let i = (f as usize).min(7);
        let a = f - i as f32;
        let p = &self.mv.path;
        Vector::new(p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * a, 0.0, p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * a)
    }

    /// the step's share of its path (physics), for a person facing `heading`: nothing for one that goes nowhere
    pub fn carry(&self, dt: f32, heading: f32) -> Vector {
        if !self.mv.whole || self.round || self.t >= self.len {
            return Vector::ZERO;
        }
        let d = self.along(self.t + dt) - self.along(self.t);
        if d.length_squared() < 1e-10 {
            return Vector::ZERO;
        }
        Rotation::from_rotation_y(heading) * d
    }

    /// The heading to face what it is aimed at from `pos` (the people records' heading: the model's +Z turned about
    /// up), turned at most rage.turn x `dt` from `heading`; `heading` itself with nothing to face.
    pub fn face(&self, pos: Vector, heading: f32, dt: f32) -> f32 {
        let Some(at) = self.at else { return heading };
        let d = at - pos;
        if d.x * d.x + d.z * d.z < 0.04 {
            return heading;
        }
        let want = d.x.atan2(d.z);
        let mut diff = (want - heading) % std::f32::consts::TAU;
        if diff > std::f32::consts::PI {
            diff -= std::f32::consts::TAU;
        } else if diff < -std::f32::consts::PI {
            diff += std::f32::consts::TAU;
        }
        let turn = get(T::Turn);
        heading + diff.clamp(-turn * dt, turn * dt)
    }
}

/// A near miss: a vehicle at `vel` passing a person at `person` within `close` metres of its side while doing at least
/// `fast` m/s, and not touching (a hit is the physics' own event). `vehicle` is its centre, `half` half its length and
/// width; all on the ground plane. The distance from its flank, when it is one.
pub fn near_miss(person: Vector, vehicle: Vector, vel: Vector, half: (f32, f32), close: f32, fast: f32) -> Option<f32> {
    let v = Vector::new(vel.x, 0.0, vel.z);
    let speed = v.length();
    if speed < fast {
        return None;
    }
    let fwd = v / speed;
    let side = Vector::new(-fwd.z, 0.0, fwd.x);
    let d = Vector::new(person.x - vehicle.x, 0.0, person.z - vehicle.z);
    let (along, across) = (d.dot(fwd), d.dot(side).abs());
    // beside it (not ahead or behind beyond its length), close to its flank but clear of it
    (along.abs() < half.0 + 0.5 && across > half.1 + 0.15 && across < half.1 + close).then_some(across - half.1)
}
