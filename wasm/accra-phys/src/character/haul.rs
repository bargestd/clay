//! Up the high side of an open craft from the sand: they turn to her, both hands on her rail, a foot against her planks and the hips up between them, then
//! the first leg over. From there on it is the climb from the water (over_side.rs), which begins with that leg in her. Seen on 25 Dec 2026 without it: beside
//! a 21 m canoe, whose rail stands at a head's height, the player rose through the air with their back to her (docs/worklog/water-ride-session.md).
//! All in her own axes (x ahead, y up, z to her right).
//!
//! Cost: a few sums a step for the one who climbs, for a second or two.
use super::astride::through;
use super::swim::smooth;
use super::*;
use accra_sea::craft_table::Kind;

/// how fast they turn to her (rad/s, at its quickest one and a half times that); how fast the hips go up her (m/s); what the reach and the leg over take besides (s)
const TURNS: f32 = 8.0;
const UP: f32 = 1.3;
const BESIDES: f32 = 0.6;
/// the hips when it ends: over her rail, out from it (m)
const OVER: [f32; 2] = [0.28, 0.10];
/// the wrists over her rail and as far each side of the hips; an ankle off her planks; how far under her rail a foot is of use; a step up her
const WRIST: f32 = 0.08;
const APART: f32 = 0.21;
const SOLE: f32 = 0.10;
const UNDER: f32 = 0.56;
const STEP: f32 = 0.38;

/// what they climb from: the hips and the ankles and wrists as they stood (left, right, left, right), the way they faced (the world's), how long it takes (s)
#[derive(Clone, Copy, Debug)]
pub struct Haul {
    pub hips: Vector,
    pub limbs: [Vector; 4],
    pub yaw: f32,
    pub long: f32,
}

/// Whether her side at the hips is too high to step over, and then how long the climb takes
pub fn high(k: &Kind, hips: Vector) -> Option<f32> {
    let s = k.section(hips.x);
    let rise = s.side + OVER[0] - hips.y;
    // (and in to her, where she is narrow low down)
    let way = hips.z.abs() - k.half_at(&s, (hips.y - 0.6).max(s.keel + 0.02)) - 0.45;
    (k.open && rise > 0.3).then_some(BESIDES + (rise + way.max(0.0)) / UP)
}

/// How deep in her side one who climbs in lands from which the last foot over goes down more slowly (m); from when to when that foot goes down in
/// over_side.rs (s), and how much more slowly
const DEEP: f32 = 0.8;
const DOWN: [f32; 2] = [0.84, 1.10];
const SLOWER: f32 = 0.55;
pub fn deep(k: &Kind, land: Vector) -> bool {
    k.section(land.x).side - land.y > DEEP
}
/// how much longer that makes it (s)
pub const LATER: f32 = (DOWN[1] - DOWN[0]) * (1.0 / SLOWER - 1.0);
/// the time of over_side.rs at `t` s into it, that foot let down with care
pub fn lowered(t: f32) -> f32 {
    let u = t - DOWN[0];
    if u <= 0.0 { t } else { DOWN[0] + (u * SLOWER).min(DOWN[1] - DOWN[0]) + (u - (DOWN[1] - DOWN[0]) / SLOWER).max(0.0) }
}

/// a stair: whole steps, the last two fifths of each going up
fn stair(v: f32) -> f32 {
    let v = v.max(0.0);
    v.floor() + smooth((v.fract() - 0.6) / 0.4)
}

impl Character {
    /// `t` s into it, beside the craft `k` that lies at `pose`; `ahead`: where along her their seat is
    #[allow(clippy::too_many_arguments)]
    pub(crate) fn haul(&mut self, anim: &Anim, g: &Gaits, sit: &Local, k: &Kind, pose: &Pose3, h: &Haul, t: f32, ahead: f32) {
        let u = (t / h.long).clamp(0.0, 1.0);
        let side = if h.hips.z < 0.0 { -1.0f32 } else { 1.0 };
        let x = h.hips.x.clamp(-k.long * 0.38, k.long * 0.38);
        let rail = k.section(x);
        let by = |x: f32, up: f32, out: f32| Vector::new(x, rail.side + up, side * (rail.half + out));
        // ---- the hips: in to her, a little down, up along her, and over her rail by a hand's breadth
        let near = Vector::new(x, h.hips.y - 0.07, side * (rail.half + 0.30).min(h.hips.z.abs()));
        let hips = through(&[(0.0, h.hips), (0.24, near), (0.74, by(x, (OVER[0] - 0.24).max(h.hips.y - rail.side), 0.25)), (1.0, by(x, OVER[0], OVER[1]))], u);
        // ---- the feet. The one nearer their seat goes over first
        let along = |j: usize| if j == 1 { side } else { -side };
        let lead = if along(1) * (ahead - x) >= 0.0 { 1 } else { 0 };
        let sand = h.limbs[0].y.min(h.limbs[1].y);
        let planks = |j: usize, more: f32| {
            let px = x + along(j) * 0.13;
            let s = k.section(px);
            let y = (sand + 0.34 + STEP * stair((hips.y - 0.55 - sand - 0.34) / STEP + more)).min(s.side - UNDER).max(sand);
            let half = if y >= s.side || (k.rail > 0.0 && y >= k.rail) { s.half } else { k.half_at(&s, y.max(s.keel + 0.02)) };
            Vector::new(px, y, side * (half + SOLE))
        };
        let mut feet = [h.limbs[0], h.limbs[1]];
        let push = 1 - lead;
        feet[push] = h.limbs[push].lerp(planks(push, 0.0), smooth((u - 0.14) / 0.2));
        {
            let on = h.limbs[lead].lerp(planks(lead, 0.5), smooth((u - 0.32) / 0.2));
            let lx = along(lead);
            feet[lead] = if u < 0.58 { on } else {
                let from = planks(lead, 0.5);
                through(&[(0.58, from), (0.80, by(x + lx * 0.36, 0.16, 0.16)), (1.0, by(x + lx * 0.30, 0.07, -0.22))], u)
            };
        }
        // ---- drawn: upright in the world, their face to her
        let q = pose.rotation;
        let at = |p: Vector| pose.transform_point(p);
        let to = q * Vector::new(0.0, 0.0, -side);
        let faces = to.x.atan2(to.z);
        let turn = Rotation::from_rotation_y(faces);
        let round = super::ready::round(h.yaw, faces);
        let yaw = h.yaw + round * smooth(t / (round.abs() / TURNS).max(0.15));
        let onto = smooth(u / 0.22);
        self.ride(anim, g, sit, 0.30 * onto + 0.35 * smooth((u - 0.6) / 0.4), [(HIPS, 0.35), (SPINE, 0.4), (CHEST, 0.25)], 0.7, at(hips), turn, (0.4 * smooth((u - 0.5) / 0.5)).clamp(0.001, 0.999), yaw);
        // (`ride` turns from the way they faced only as far as it bends them to the seat's pose: all of the way here)
        self.yaw = yaw;
        self.root = at(hips) - Rotation::from_rotation_y(yaw) * self.pose.pos[HIPS];
        self.ease_kept(anim, at(hips), t / 0.5);
        let hold = [0usize, 1].map(|j| by(x + along(j) * APART, WRIST, -0.03));
        for j in [0, 1] { crate::craft_ride::lean_to(self, j == 1, at(hold[j]), 0.8 * onto); }
        for j in [0, 1] {
            let out = q * Vector::new(along(j), 0.0, 0.0);
            self.foot_to(j == 1, at(feet[j]), 1.0);
            self.knee_to(j == 1, to * 0.25 + out * if j == lead { 0.6 + 0.3 * smooth((u - 0.55) / 0.2) } else { 0.6 } + Vector::Y * 0.35, smooth((u - 0.12) / 0.15));
            self.reach(j == 1, at(hold[j]), onto);
            self.elbow_to(j == 1, out * 0.7 - Vector::Y * 0.6 - to * 0.3, onto);
        }
    }
}
