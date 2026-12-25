//! Out of the water by an edge: a jetty, a rock, a canoe's or a boat's side, a jet ski's stern. Found by looking (`find_edge`): what stands ahead at the
//! water, where its top is and whether there is room on it. Swum up against, they hold on; pushed on, or with Space, they climb: the hands stay on the
//! real edge by IK while it moves, the hips go the way the capture's went over its own (its edge is at 0, 0: tools/npc/water_bake.mjs climb). Into a craft the climb ends over her side and
//! craft_ride.rs has them from there (`Game::people_board`).
use super::swim::{once, sample, smooth, turn_to, way, Doing, CLIMB, HOLD};
use super::*;

/// how far ahead an edge is taken hold of (m, from the hips), and the highest over the water one climbs onto out of it
const NEAR: f32 = 1.15;
const HIGHEST: f32 = 1.35;
/// the steepest slant hands still hold on to (how much of its normal points up)
const SLANT: f32 = 0.3;
/// how much further in a rock's top is than its foot under the water, at most (m)
const SLOPES: f32 = 0.7;
/// how long the climb is (s), and how far through it a craft has them
const LONG: f32 = 2.9;
const ABOARD: f32 = 0.5;
/// (a jet ski, once they are on her swim board: astride.rs)
const ON_BOARD: f32 = 0.55;
/// onto a rock they go on up to where one can stand while a foot is off it, not sliding on it: from when to when of the climb each foot is in the air
/// (left, right), and the body with them
const AIRED: [[f32; 2]; 2] = [[0.31, 0.49], [0.49, 0.67]];
const GOES: [f32; 2] = [0.31, 0.66];
/// the clip gets up on its toes: from when its heels come down, till when, and how high its ankles are over its flat top before that (m on the rig)
const HEELS: [f32; 2] = [0.70, 0.93];
const TIPTOE: f32 = 0.2;
const ANKLE: f32 = 0.085;
/// the hands either side of the middle, and the hips out from the edge, holding on (m)
pub(super) const APART: f32 = 0.23;
const HANG: f32 = 0.44;
/// the hips against the edge while climbing, without the clip: how far through, over the top, out from it (m on the rig)
const WAY: [[f32; 3]; 7] = [[0.0, -0.78, 0.45], [0.18, -0.51, 0.49], [0.32, 0.21, 0.26], [0.46, 0.4, 0.02], [0.6, 0.66, -0.15], [0.78, 0.55, -0.3], [1.0, 1.0, -0.28]];

#[derive(Clone, Copy, Debug)]
pub struct Edge {
    /// what moves it, if it moves: then the place and the way out are in its own axes
    pub body: Option<RigidBodyHandle>,
    pub at: Vector,
    /// out from it, along the water
    pub n: Vector,
    /// how far off the hips were
    pub gap: f32,
    /// how squarely they swam at it (1: straight)
    pub face: f32,
    /// the craft it is (her slot), once looked up: -1 not yet, -2 none
    pub craft: i32,
    /// a jet ski's: swum round to
    pub round: bool,
    /// which way they swam at it (the world's)
    came: Vector,
    t: f32,
    /// pushed against for (s); asked to climb
    pushed: f32,
    up: bool,
    /// where they stand at the end, from `at` (0, 0, 0: a step in from the edge); how far out from it the rock comes under the water (m)
    end: Vector,
    out: f32,
    /// where the hips were as the climb began: over the top, out from it, aside
    from: [f32; 3],
}

impl Edge {
    pub fn shift(&mut self, d: Vector) {
        if self.body.is_none() {
            self.at += d;
        }
    }
    /// the place and the way out, now
    pub fn now(&self, ph: &Phys) -> Option<(Vector, Vector)> {
        let Some(h) = self.body else { return Some((self.at, self.n)) };
        let p = ph.w.bodies.get(h)?.position();
        let n = p.rotation * self.n;
        Some((p.transform_point(self.at), Vector::new(n.x, 0.0, n.z).normalize_or(Vector::X)))
    }
}

impl Character {
    pub(super) fn find_edge(&self, ph: &Phys, hips: Vector, dir: Vector, level: f32) -> Option<Edge> {
        let f = QueryFilter::default().exclude_rigid_body(self.body).exclude_sensors().groups(groups(G_ALL, G_GROUND | G_BUILDING | G_PROP | G_VEHICLE));
        // (a rock slants: it stops the chest under the water before the hands are at it over it, so they reach on from there)
        let low = ph.w.cast_ray(&Ray::new(Vector::new(hips.x, level - 0.4, hips.z), dir), NEAR, true, f).map_or(NEAR, |(_, t)| t);
        let reach = (low + SLOPES).clamp(NEAR, 1.7);
        let mut best: Option<(f32, Vector, ColliderHandle)> = None;
        // (the last two under the water: a rock that shelves out just below it is crept out on, hands on it down there)
        for up in [0.08, 0.35, 0.7, 1.1, -0.12, -0.3] {
            if up < 0.0 && (best.is_some() || low >= NEAR) {
                continue;
            }
            let o = Vector::new(hips.x, level + up, hips.z);
            let Some((h, hit)) = ph.w.cast_ray_and_get_normal(&Ray::new(o, dir), reach, false, f) else { continue };
            let n = Vector::new(hit.normal.x, 0.0, hit.normal.z);
            if n.length() < 0.25 || n.normalize().dot(dir) > -0.4 || best.is_some_and(|b| b.0 <= hit.time_of_impact + 0.03) {
                continue;
            }
            best = Some((hit.time_of_impact, n.normalize(), h));
        }
        let (gap, n, h) = best?;
        // its top, a hand's breadth in
        let from = level + HIGHEST + 0.5;
        let still = ph.w.colliders.get(h).and_then(|c| c.parent()).and_then(|b| ph.w.bodies.get(b)).is_none_or(|b| b.is_fixed());
        // (or, on a rock still too steep there, a little further)
        let mut found = None;
        for into in if still { &[0.13f32, 0.28, 0.43][..] } else { &[0.13] } {
            let on = Vector::new(hips.x, 0.0, hips.z) + dir * gap - n * *into;
            let Some((_, hit)) = ph.w.cast_ray_and_get_normal(&Ray::new(on.with_y(from), -Vector::Y), HIGHEST + 1.0, false, f) else { continue };
            let top = from - hit.time_of_impact;
            if top > level + HIGHEST || top < level - if still { 0.45 } else { 0.2 } {
                break;
            }
            if hit.normal.y >= SLANT {
                found = Some((on, hit, top));
                break;
            }
        }
        let (on, hit, top) = found?;
        // (room on it for one who kneels)
        if ph.w.cast_ray(&Ray::new(on.with_y(top + 0.1), Vector::Y), 1.0, false, f).is_some() {
            return None;
        }
        let (at, face) = ((on + n * 0.1).with_y(top), -n.dot(dir));
        // a rock slants: under the water it comes out further than where the hands are, and one stands on it only where it is flat enough
        let mut out = 0.0f32;
        for down in [0.3, 0.7] {
            if let Some((_, t)) = ph.w.cast_ray(&Ray::new(Vector::new(hips.x, level - down, hips.z), dir), reach, true, f) {
                out = out.max((Vector::new(hips.x, 0.0, hips.z) + dir * t - at.with_y(0.0)).dot(n));
            }
        }
        let mut end = Vector::ZERO;
        if hit.normal.y < 0.8 || out > 0.15 {
            let mut flat = 0.74;
            for i in 2..=13 {
                let q = at - n * (i as f32 * 0.125);
                let Some((_, k)) = ph.w.cast_ray_and_get_normal(&Ray::new(q.with_y(at.y + 1.0), -Vector::Y), 1.5, false, f) else { continue };
                if k.normal.y > flat + 0.02 {
                    flat = k.normal.y;
                    end = q.with_y(at.y + 1.0 - k.time_of_impact) - at;
                }
                if flat > 0.93 {
                    break;
                }
            }
            if end == Vector::ZERO {
                return None;
            }
        }
        let body = ph.w.colliders.get(h).and_then(|c| c.parent()).filter(|b| ph.w.bodies.get(*b).is_some_and(|b| !b.is_fixed()));
        let (at, n) = match body.and_then(|b| ph.w.bodies.get(b)) {
            Some(b) => (b.position().inverse_transform_point(at), b.rotation().inverse() * n),
            None => (at, n),
        };
        if body.is_some() && gap > NEAR {
            return None;
        }
        let gap = gap.min(low + 0.15);
        let (end, out) = if body.is_some() { (Vector::ZERO, 0.0) } else { (end, (out - 0.1).clamp(0.0, 0.45)) };
        Some(Edge { body, at, n, gap, face, craft: if body.is_some() { -1 } else { -2 }, round: false, came: dir, t: 0.0, pushed: 0.0, up: false, end, out, from: [0.0; 3] })
    }

    /// a jet ski they swim at, at her stern whichever way they come: her sides are too round and slippery to be an edge
    pub(super) fn her_stern(&self, ph: &Phys, hips: Vector, dir: Vector) -> Option<Edge> {
        let (h, at, n, slot) = self.swim.stern?;
        let p = ph.w.bodies.get(h)?.position();
        let q = p.inverse_transform_point(hips);
        let to = p.transform_point(Vector::new(q.x.clamp(-1.1, 1.1), 0.0, 0.0)) - hips;
        let gap = to.with_y(0.0).length() - 0.4;
        let face = to.with_y(0.0).normalize_or_zero().dot(dir);
        (gap < NEAR && face > 0.4).then_some(Edge { body: Some(h), at, n, gap, face: face.max(0.61), craft: slot, round: true, came: dir, t: 0.0, pushed: 0.0, up: false, end: Vector::ZERO, out: 0.0, from: [0.0; 3] })
    }

    pub(super) fn hold_on(&mut self, anim: &Anim, e: Edge, up: bool) {
        self.begin(anim, Doing::Hold(Edge { up, ..e }));
        self.swim.p = self.hips();
        self.swim.off = 0.0;
        self.swim.go = 0.0;
        self.swim.top = 1.0;
        self.swim.lean = 0.0;
        self.swim.clear = 0.0;
        self.swim.rise = 0.0;
    }

    /// how far off the edge's face the hips are kept so that no knee, foot or elbow under its top goes into it, m
    fn cleared(&mut self, at: Vector, n: Vector, k: f32, out: f32) -> f32 {
        let turn = Rotation::from_rotation_y(self.yaw);
        let into = [FARM_L, FARM_R, SHIN_L, SHIN_R, FOOT_L, FOOT_R].into_iter().map(|b| self.root + turn * self.pose.pos[b] - at).filter(|p| p.y < -0.02 * k)
            .map(|p| 0.05 * k + out * 0.5 * (p.y * -1.4).min(1.0) - p.dot(n)).fold(-1.0, f32::max);
        let want = (self.swim.clear + into).clamp(0.0, 0.35 + out * 0.5);
        self.swim.clear += (want - self.swim.clear) * ((if want > self.swim.clear { 40.0 } else { 6.0 }) * DT).min(1.0);
        self.swim.clear
    }

    /// Which way they are turned as they hold on: the clips' people lean out over a low edge, their heads past it. Where it stands higher than that they
    /// hang upright, the head this side of it (`at`, its way out `n`)
    fn upright(&mut self, at: Vector, n: Vector, hips: Vector, k: f32) -> Rotation {
        let d = self.pose.pos[HEAD] - self.pose.pos[HIPS];
        let long = d.y.hypot(d.z).max(0.2);
        // (as it would be without the lean)
        let bare = d.z.atan2(d.y) + self.swim.lean;
        let room = (((hips - at).dot(n) - 0.17 * k) / long).clamp(-0.4, 1.0).asin();
        let under = smooth((at.y + 0.13 * k - (hips.y + long * bare.cos())) / (0.12 * k));
        let want = (bare - room).clamp(0.0, 1.2) * under;
        self.swim.lean += (want - self.swim.lean) * (13.0 * DT).min(1.0);
        Rotation::from_rotation_y(self.heading) * Rotation::from_rotation_x(-self.swim.lean)
    }

    /// both hands on the edge, as much as each `w` says
    fn grip(&mut self, ph: &Phys, at: Vector, n: Vector, w: [f32; 2], rock: bool) {
        for (k, to) in self.holds(ph, at, n, w, rock, true).into_iter().enumerate() {
            self.reach(k == 1, to, w[k]);
            if w[k] > 0.0 {
                self.touch(4 << k);
                // (the elbow out and down, as on the way up: left to the clip it flew from one side of the arm to the other as the hold rose and fell)
                let e = super::astride::elbow(k == 1);
                self.elbow_to(k == 1, Vector::Y * e.y - n * e.x + Vector::Y.cross(n) * e.z, w[k]);
                self.palm(k == 1, to, -n, w[k]);
            }
        }
    }
    /// a hand lying on an edge, `w` of the way: its fingers along `along`, its palm down (left as its clip has it, it was half round against the
    /// arm that came to that edge from somewhere else)
    pub(super) fn palm(&mut self, right: bool, at: Vector, along: Vector, w: f32) {
        let hand = if right { HAND_R } else { HAND_L };
        let was = self.pose;
        crate::grip::lay(self, right, at, along, -Vector::Y);
        let turn = self.pose.rot[hand];
        self.pose = was;
        self.pose.rot[hand] = was.rot[hand].slerp(turn, w.clamp(0.0, 1.0)).normalize();
        if right {
            self.pose.rot[PROP] = self.pose.rot[hand];
        }
    }
    /// where the wrists go for it (left, right); `slide`: on a rock, nearer along it where the arms do not reach that far
    fn holds(&self, ph: &Phys, at: Vector, n: Vector, w: [f32; 2], rock: bool, slide: bool) -> [Vector; 2] {
        let side = Vector::Y.cross(-n);
        [(0, 1.0f32), (1, -1.0)].map(|(k, s)| {
            // (the wrist a little back from the edge and over it: the fingers lie on it)
            let mut to = at + side * s * APART + n * 0.03;
            if rock && w[k] > 0.0 {
                // (a rock is not level from hand to hand, and where its top is narrow the hands are closer together)
                let near = to - side * s * (APART - 0.1);
                let on = |q: Vector| self.floor(ph, q + Vector::Y * 0.3, 0.55).map(|y| q.with_y(y));
                to = on(to).or_else(|| on(near)).unwrap_or(near);
            }
            let to = to + Vector::Y * 0.035;
            if !rock || !slide || w[k] <= 0.0 {
                return to;
            }
            // (out of the arm's reach: as much nearer, on the rock, as brings it into it)
            let p = &self.pose.pos;
            let [a, b, c] = if k == 1 { [UARM_R, FARM_R, HAND_R] } else { [UARM_L, FARM_L, HAND_L] };
            let arm = ((p[b] - p[a]).length() + (p[c] - p[b]).length()) * 0.97;
            let from = self.root + Rotation::from_rotation_y(self.yaw) * p[a];
            if (to - from).length() <= arm {
                return to;
            }
            let at = |f: f32| {
                let q = to.lerp(from, f).with_y(to.y);
                self.floor(ph, q + Vector::Y * 0.5, 1.2).map_or(q, |y| q.with_y(y + 0.035))
            };
            let (mut lo, mut hi) = (0.0f32, 1.0f32);
            for _ in 0..5 {
                let mid = (lo + hi) * 0.5;
                if (at(mid) - from).length() > arm { lo = mid } else { hi = mid }
            }
            at(hi)
        })
    }
    /// on a rock: the body brought in to where its arms reach their holds, as much as each `w` says (a rock comes out under them, and they lie further off it)
    fn within(&mut self, ph: &mut Phys, holds: [Vector; 2], w: [f32; 2]) {
        let turn = Rotation::from_rotation_y(self.yaw);
        let p = &self.pose.pos;
        let mut by = Vector::ZERO;
        for (i, [a, b, c]) in [[UARM_L, FARM_L, HAND_L], [UARM_R, FARM_R, HAND_R]].into_iter().enumerate() {
            let arm = ((p[b] - p[a]).length() + (p[c] - p[b]).length()) * 0.97;
            let d = holds[i] - (self.root + Vector::Y * self.swim.rise + turn * p[a]);
            let far = d.length() - arm;
            if far > 0.0 {
                by += d.normalize() * far * w[i] * 0.6;
            }
        }
        let by = by.clamp_length_max(0.4);
        self.root += by;
        self.pos += by;
        self.place_body(ph);
    }

    /// on a rock: a knee that is in it turned out from it, about the line from its hip to its foot
    fn knees_out(&mut self, ph: &Phys, k: f32, n: Vector) {
        for (right, b, side) in [(false, SHIN_L, 1.0f32), (true, SHIN_R, -1.0)] {
            let p = self.root + Rotation::from_rotation_y(self.yaw) * self.pose.pos[b];
            if let Some(top) = self.floor(ph, p + Vector::Y * 1.0, 1.0 + 0.08 * k) {
                let deep = top + 0.08 * k - p.y;
                self.knee_to(right, Vector::Y * 0.8 + n * 0.5 + Vector::Y.cross(-n) * side * 0.5, smooth(deep / (0.22 * k)));
            }
        }
    }

    /// on a rock, once posed: raised until no knee is in it (nor elbow: `arms`); down again it eases
    fn raise(&mut self, ph: &mut Phys, k: f32, arms: bool) {
        let turn = Rotation::from_rotation_y(self.yaw);
        let need = [SHIN_L, SHIN_R, FARM_L, FARM_R].into_iter().take(if arms { 4 } else { 2 }).filter_map(|b| {
            let p = self.root + turn * self.pose.pos[b];
            self.floor(ph, p + Vector::Y * 1.0, 1.1 + 0.07 * k).map(|top| top + 0.07 * k - p.y)
        }).fold(0.0, f32::max).min(0.6);
        let by = need - self.swim.rise;
        self.swim.rise += if by > 0.0 { by.min(3.5 * DT) } else { by * (5.0 * DT).min(1.0) };
        self.root.y += self.swim.rise;
        self.pos.y += self.swim.rise;
        self.place_body(ph);
    }

    /// on a rock: (`out`: its way out, the knees turned from it) each foot that is in it is set on it, `w` of the way, and each hand that has let go of its hold (`free`)
    fn limbs_on(&mut self, ph: &Phys, k: f32, w: f32, free: [f32; 2], out: Option<Vector>, elbows: bool) {
        for (i, b) in [HAND_L, HAND_R].into_iter().enumerate() {
            let p = self.root + Rotation::from_rotation_y(self.yaw) * self.pose.pos[b];
            let Some(top) = self.floor(ph, p + Vector::Y * 1.0, 1.1).filter(|t| free[i] > 0.0 && t + 0.035 > p.y) else { continue };
            self.reach(i == 1, p.with_y(top + 0.035), free[i]);
            self.touch(4 << i);
        }
        for (right, b) in [(false, FOOT_L), (true, FOOT_R)] {
            let p = self.root + Rotation::from_rotation_y(self.yaw) * self.pose.pos[b];
            if let Some(top) = self.floor(ph, p + Vector::Y * 1.0, 1.1 + 0.085 * k) {
                self.foot_to(right, p.with_y(p.y.max(top + 0.085 * k)), w);
                self.touch(1 << right as u8);
            }
        }
        if let Some(n) = out {
            self.knees_out(ph, k, n);
        }
        // (what the legs and arms, set on it, still have in it: up by that from the next step on. Not for an elbow where that takes their hands off it)
        let turn = Rotation::from_rotation_y(self.yaw);
        let left = [SHIN_L, SHIN_R, FARM_L, FARM_R].into_iter().take(if elbows { 4 } else { 2 }).filter_map(|b| {
            let p = self.root + turn * self.pose.pos[b];
            self.floor(ph, p + Vector::Y * 1.0, 1.0 + 0.04 * k).map(|top| top + 0.04 * k - p.y)
        }).fold(0.0, f32::max);
        self.swim.rise = (self.swim.rise + left.min(4.0 * DT)).min(0.7);
    }

    pub(super) fn holding(&mut self, ph: &mut Phys, anim: &Anim, g: &Gaits, e: Edge, want: Vector) {
        let mut e = e;
        e.t += DT;
        let k = self.tall(anim);
        let (Some((at, n)), Some(a)) = (e.now(ph), self.swim.wet) else { return self.let_go(anim, Doing::Swim) };
        let flat = Vector::new(want.x, 0.0, want.z).normalize_or_zero();
        let ask = self.swim.ask;
        // (away from it, or under: let go. Pushed on for a moment, or Space: up)
        // (they swim round a jet ski while the same key is held: to her is the way they came at her, wherever along her they are by now)
        // (or, on their way round her, to her middle)
        let hers = e.body.and_then(|b| ph.w.bodies.get(b)).filter(|_| e.round).map(|b| (self.swim.p - b.translation()).with_y(0.0).normalize_or(-e.came));
        let out = match hers { Some(h) if flat.dot(h) < flat.dot(-e.came) => h, Some(_) => -e.came, None => n };
        // (bound for her by F there is no key to let go with: a direction pressed ends that first, water/people.rs)
        let flat = if self.swim.bound.is_some() { -out } else { flat };
        if flat.dot(out) > 0.45 || at.y < a.level - 0.5 || at.y > a.level + HIGHEST + 0.5 {
            return self.let_go(anim, Doing::Swim);
        }
        if ask.down_now && a.depth() > 1.0 {
            return self.let_go(anim, Doing::Under);
        }
        e.pushed = if flat.dot(-out) > 0.6 { e.pushed + DT } else { 0.0 };
        e.up |= ask.up_now || e.pushed > 0.75;
        // hanging by the hands, as low as the water has them and the arms reach
        let mut to = at;
        // (the further a rock comes out under them the higher they are on it, or the arms do not reach)
        to.y = (a.level - 0.42 * k).max(at.y - (0.86 - 1.3 * e.out) * k).min(at.y + 0.1);
        // (the higher it is over them the nearer they hang to it: the arms are only so long)
        to += n * (HANG - 0.24 * ((at.y - to.y - 0.5) / 0.36).clamp(0.0, 1.0)) * k + n * self.cleared(at, n, k, e.out);
        let mut far = false;
        if e.round {
            // (round a jet ski to her stern: clear of her side first)
            let q = self.swim.p - at;
            let (back, side) = (q.dot(n), q - n * q.dot(n));
            let side = Vector::new(side.x, 0.0, side.z);
            if back < 0.2 && side.length() > 0.3 {
                to = (at + side.normalize() * 0.95 + n * 0.55).with_y(to.y);
                far = true;
            }
            far |= Vector::new(to.x - self.swim.p.x, 0.0, to.z - self.swim.p.z).length() > 0.35;
        }
        let by = (to - self.swim.p) * (7.0 * DT).min(1.0);
        let by = by.clamp_length_max((if far { 1.5 } else { 1.9 }) * DT);
        // (moved with it: what holds it may be going)
        let v = e.body.and_then(|b| ph.w.bodies.get(b)).map_or(Vector::ZERO, |b| b.velocity_at_point(at));
        let went = self.slide(ph, self.swim.p, by + v * DT);
        self.swim.p += went;
        if (self.swim.p - to).length() > if e.round { 5.0 } else { 2.2 } {
                return self.let_go(anim, Doing::Swim);
        }
        self.swim.v = Vector::new(v.x, 0.0, v.z);
        self.swim.carried = Vector::ZERO;
        self.heading += turn_to(self.heading, (-n.x).atan2(-n.z)) * (6.0 * DT).min(1.0);
        self.swim.breath = (self.swim.breath + DT / 3.5).min(1.0);
        self.swim.tumble = 0.0;
        self.swim.was = a.level;
        let mut l = Local::default();
        let c = g.moves.water.get(HOLD);
        let len = c.and_then(|c| anim.clips.get(c)).map_or(3.0, |c| c.len.max(1) as f32 / 30.0);
        sample(anim, c, (e.t / len).fract(), &mut l, hang);
        let hips = self.swim.p;
        let turn = self.upright(at, n, hips, k);
        self.hang(ph, anim, &l, turn, hips);
        let w = if far { 0.0 } else { smooth(e.t / 0.3) };
        let rock = e.end != Vector::ZERO;
        if rock {
            self.raise(ph, k, false);
        }
        self.grip(ph, at, n, [w; 2], rock);
        if rock {
            self.limbs_on(ph, k, w, [w; 2], None, true);
        }
        self.swim.doing = Doing::Hold(e);
        if e.up && e.t > 0.35 && !far && e.craft != -1 {
            let q = hips - at;
            e.from = [q.y / k, (q.dot(n) - self.swim.clear) / k, q.dot(Vector::Y.cross(-n)) / k];
            self.swim.mark(Vector::new(hips.x, a.level, hips.z), 1.5, 12.0, 0.25);
            self.from = self.local;
            self.swim.mix = 0.3;
            self.swim.mix_len = 0.3;
            self.swim.doing = Doing::Climb(e, 0.0);
        }
    }

    fn let_go(&mut self, anim: &Anim, to: Doing) {
        self.begin(anim, to);
        self.swim.top = 1.0;
        self.swim.t = 0.0;
        if matches!(to, Doing::Under) {
            self.swim.duck = 0.5;
            self.swim.v = Vector::Y * -0.8;
        }
    }

    pub(super) fn climbing(&mut self, ph: &mut Phys, anim: &Anim, g: &Gaits, e: Edge, u: f32) {
        let k = self.tall(anim);
        let Some((at, n)) = e.now(ph) else { return self.let_go(anim, Doing::Swim) };
        let u = (u + DT / LONG).min(1.0);
        // the hips' way over the top, from where they hung
        let mut l = Local::default();
        let c = g.moves.water.get(CLIMB);
        match c {
            Some(c) => once(anim, c, u, &mut l),
            None => up(&mut l, u),
        }
        let (first, mut y, mut o, mut aside) = match c {
            Some(c) => {
                let mut f = Local::default();
                anim.sample(c, 0.0, &mut f);
                ([f.hips.y, -f.hips.z, f.hips.x], l.hips.y, -l.hips.z, l.hips.x)
            }
            None => {
                let i = WAY.iter().rposition(|p| p[0] <= u).unwrap_or(0).min(WAY.len() - 2);
                let f = (u - WAY[i][0]) / (WAY[i + 1][0] - WAY[i][0]);
                ([WAY[0][1], WAY[0][2], 0.0], WAY[i][1] + (WAY[i + 1][1] - WAY[i][1]) * f, WAY[i][2] + (WAY[i + 1][2] - WAY[i][2]) * f, 0.0)
            }
        };
        let start = 1.0 - smooth(u / 0.24);
        y += (e.from[0] - first[0]) * start;
        o += (e.from[1] - first[1]) * start;
        aside += (e.from[2] - first[2]) * start;
        // (a rock comes out under them: they go up over it by their knees and feet, not off it out of their arms' reach)
        let clear = if e.end == Vector::ZERO {
            self.cleared(at, n, k, e.out)
        } else {
            self.swim.clear *= 1.0 - 5.0 * DT;
            self.swim.clear
        };
        let clear = clear * (1.0 - smooth((u - 0.4) / 0.15));
        // (its hips down with its heels)
        let high = y;
        let heels = smooth((u - HEELS[0]) / (HEELS[1] - HEELS[0]));
        let ankle = |h: f32| (h + (ANKLE * k - h) * heels).max(ANKLE * k);
        y -= (TIPTOE - ANKLE) * heels;
        let hips = at + (Vector::Y * y + n * o + Vector::Y.cross(-n) * aside) * k + n * clear;
        // (on a rock: on up to where one can stand)
        let rock = e.end != Vector::ZERO;
        let whole = if rock { e.end + n * 0.25 * k } else { Vector::ZERO };
        let part = |by: [f32; 2]| smooth((u - by[0]) / (by[1] - by[0]));
        let step = whole * part(GOES);
        let mut hips = hips + step;
        if rock {
            // (as high over what the feet are on as the clip's are over its flat top)
            let turn = Rotation::from_rotation_y(self.yaw);
            let mean = [FOOT_L, FOOT_R].into_iter().filter_map(|b| self.floor(ph, self.root + turn * self.pose.pos[b] + Vector::Y * 0.8, 2.0)).fold((0.0, 0.0f32), |a, y| (a.0 + y, a.1 + 1.0));
            if mean.1 > 0.0 {
                hips.y += (mean.0 / mean.1 + y * k - hips.y) * smooth((u - 0.5) / 0.2);
            }
            // (never lower over it than one on their knees)
            if let Some(top) = self.floor(ph, hips + Vector::Y * 1.2, 2.0) {
                hips.y = hips.y.max(top + (0.22 + 0.3 * smooth((u - 0.3) / 0.25)) * k * smooth(u / 0.25));
            }
        }
        let v = e.body.and_then(|b| ph.w.bodies.get(b)).map_or(Vector::ZERO, |b| b.velocity_at_point(at));
        self.swim.v = v;
        self.swim.carried = Vector::ZERO;
        self.swim.p = hips;
        self.heading += turn_to(self.heading, (-n.x).atan2(-n.z)) * (9.0 * DT).min(1.0);
        let turn = self.upright(at, n, hips, k);
        self.hang(ph, anim, &l, turn, hips);
        let held = [1.0 - smooth((u - 0.4) / 0.1), 1.0 - smooth((u - 0.52) / 0.12)];
        if rock {
            if held[1] > 0.0 {
                let to = self.holds(ph, at, n, held, true, false);
                self.within(ph, to, held);
            }
            // (the knees out from it before the whole of them is lifted over them)
            self.knees_out(ph, k, n);
            self.raise(ph, k, held[1] < 0.95);
            // (over it, not upright as under a ledge)
            let to = self.holds(ph, at, n, held, true, false);
            for i in [0, 1] {
                // (not back to a hold their hips have passed)
                let ahead = smooth((self.hips() - to[i]).dot(n) / 0.3);
                crate::craft_ride::lean_to(self, i == 1, to[i], held[i] * ahead);
            }
        }
        if e.round { self.over_stern(anim, at, n, e.at, u) } else { self.grip(ph, at, n, held, rock) }
        if rock {
            self.knees_out(ph, k, n);
            // (each foot goes on with its own step, and is as high over the rock there as the clip's is over its flat top)
            let on = smooth((u - 0.36) / 0.12);
            if on > 0.0 {
                for (right, b) in [(false, FOOT_L), (true, FOOT_R)] {
                    let rel = Rotation::from_rotation_y(self.yaw) * (self.pose.pos[b] - self.pose.pos[HIPS]);
                    let p = self.root + Rotation::from_rotation_y(self.yaw) * self.pose.pos[b];
                    let to = p + (whole * (part(AIRED[right as usize]) - part(GOES))).with_y(0.0);
                    if let Some(top) = self.floor(ph, to + Vector::Y * 1.0, 2.0) {
                        // (one still down in the water behind them is left to it)
                        let up = rel.y + high * k;
                        self.foot_to(right, to.with_y(top + ankle(up)), on * smooth((up / k + 0.22) / 0.2));
                        self.touch(1 << right as u8);
                    }
                }
            }
            self.limbs_on(ph, k, 1.0, [1.0; 2], Some(n), held[1] < 0.95);
        } else if heels > 0.0 {
            for (right, b) in [(false, FOOT_L), (true, FOOT_R)] {
                let p = self.root + Rotation::from_rotation_y(self.yaw) * self.pose.pos[b];
                self.foot_to(right, p.with_y(at.y + ankle(p.y - hips.y + high * k)), 1.0);
                self.touch(1 << right as u8);
            }
        }
        // (the foot flat, turned out as it was)
        for b in [FOOT_L, FOOT_R] {
            let q = self.pose.rot[b];
            let flat = Rotation::from_xyzw(0.0, q.y, 0.0, q.w).normalize();
            self.pose.rot[b] = q.slerp(flat, heels).normalize();
        }
        // (no foot in what is climbed, once it is over it)
        if u > 0.45 && !rock {
            for (right, b) in [(false, FOOT_L), (true, FOOT_R)] {
                let p = self.root + Rotation::from_rotation_y(self.yaw) * self.pose.pos[b];
                let low = at.y + 0.085 * k - p.y;
                if low > 0.0 && (p - at).dot(n) < 0.02 {
                    self.foot_to(right, p + Vector::Y * low, 1.0);
                    self.touch(1 << right as u8);
                }
            }
        }
        self.swim.doing = Doing::Climb(e, u);
        if u > if e.round { ON_BOARD } else { ABOARD } && e.craft >= 0 && self.swim.board < 0 {
            self.swim.board = e.craft;
        }
        if u >= 1.0 {
            let to = if e.end == Vector::ZERO { (at - n * 0.25 * k).with_y(at.y) } else { at + e.end };
            let mut y = self.floor(ph, to + Vector::Y * 0.5, 1.0).unwrap_or(at.y);
            if rock {
                // (on a slant the round foot of what they stand in touches beside its middle: set down in the rock it was thrown off it at 4 m/s)
                let g = [Vector::X, Vector::Z].map(|d| [d, -d].map(|d| self.floor(ph, to + d * 0.12 + Vector::Y * 0.5, 1.0).unwrap_or(y)));
                let slope = ((g[0][0] - g[0][1]) / 0.24).hypot((g[1][0] - g[1][1]) / 0.24).min(1.2);
                y += RADIUS * ((1.0 + slope * slope).sqrt() - 1.0) + 0.02;
            }
            self.swim.v = Vector::ZERO;
            self.on_feet(ph, anim, to.with_y(y), 0.35);
        }
    }

    /// which way they face as they hold on: of a craft, for the checks
    pub fn held(&self) -> Option<Edge> {
        match self.swim.doing {
            Doing::Hold(e) | Doing::Climb(e, _) => Some(e),
            _ => None,
        }
    }
}

// ---- without the clips
fn hang(l: &mut Local, _: f32) {
    let x = Rotation::from_rotation_x;
    (l.rot[UARM_L], l.rot[UARM_R]) = (x(-1.9), x(-1.9));
    (l.rot[FARM_L], l.rot[FARM_R]) = (x(-0.6), x(-0.6));
    (l.rot[THIGH_L], l.rot[THIGH_R]) = (x(0.2), x(-0.15));
    (l.rot[SHIN_L], l.rot[SHIN_R]) = (x(0.5), x(0.4));
}
fn up(l: &mut Local, u: f32) {
    let x = Rotation::from_rotation_x;
    let over = smooth(u / 0.4) * (1.0 - smooth((u - 0.75) / 0.25));
    let knee = smooth((u - 0.35) / 0.2) * (1.0 - smooth((u - 0.8) / 0.2));
    l.rot[HIPS] = x(0.75 * over);
    (l.rot[UARM_L], l.rot[UARM_R]) = (x(-1.6 * (1.0 - u)), x(-1.6 * (1.0 - u)));
    (l.rot[THIGH_L], l.rot[THIGH_R]) = (x(-1.6 * knee), x(-1.2 * knee));
    (l.rot[SHIN_L], l.rot[SHIN_R]) = (x(1.9 * knee), x(1.7 * knee));
    let _ = way;
}
