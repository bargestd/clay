// The senses: what the body knows of itself and its surroundings each step, before any delay. Proprioception (every
// part's place, turn and speed; the centre of mass and its speed), the vestibular sense (the chest's and head's
// uprightness, turning and acceleration), touch (which parts touch anything, which are held up by what they touch,
// and the hits this step), the ground (its height and slope under the body, the support polygon of the feet on it),
// and sight (the most pressing thing coming at the body: when and where it will hit).
//
// Cost: one pass over the parts and their contact pairs, two ray casts, one shape query for threats (a few colliders);
// nothing allocated.
use super::plan::{BodyPlan, Role};
use super::pose::{hull, inside, xz, MAX_PARTS};

/// a part holds the body up when it carries at least this share of its weight
const SUPPORT_SHARE: f32 = 0.03;
/// a contact point this near (m) touches
const TOUCH_DIST: f32 = 0.005;
/// a part that carried the body still holds it up for this long (s) after its load drops, unless it rises more than
/// SUPPORT_RISE (m): the feet's loads flicker through nothing as the body is shoved or lands, and a polygon that came
/// and went for a step made the balance give up
const SUPPORT_HOLD: f32 = 0.06;
const SUPPORT_RISE: f32 = 0.02;
use crate::world::{ud_item, ud_owner, World, G_ALL, NONE};
use rapier3d::prelude::*;

#[derive(Clone, Copy, Debug)]
pub struct PartState {
    /// the part's frame (its joint) and turn
    pub pos: Vector,
    pub rot: Rotation,
    /// its centre of mass and that point's velocity
    pub com: Vector,
    pub vel: Vector,
    pub angvel: Vector,
    pub mass: f32,
    /// the mean of its principal moments of inertia about its centre of mass
    pub inertia: f32,
}

impl Default for PartState {
    fn default() -> Self {
        PartState { pos: Vector::ZERO, rot: Rotation::IDENTITY, com: Vector::ZERO, vel: Vector::ZERO, angvel: Vector::ZERO, mass: 1.0, inertia: 0.01 }
    }
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Hit {
    pub part: usize,
    /// N s, and the speed change it gave the part (m/s)
    pub impulse: f32,
    pub dv: f32,
    pub point: Vector,
    /// from what hit towards the part
    pub dir: Vector,
    pub other: u32,
}

#[derive(Clone, Copy, Debug)]
pub struct Threat {
    pub item: u32,
    /// where it will be closest, when (s from now), how close it comes to the body's axis, and how fast it comes
    pub at: Vector,
    pub ttc: f32,
    pub miss: f32,
    pub speed: f32,
    pub vel: Vector,
    pub mass: f32,
    /// its own size (the radius of its bounding sphere)
    pub size: f32,
}

#[derive(Clone)]
pub struct Senses {
    pub n: usize,
    pub parts: [PartState; MAX_PARTS],
    pub com: Vector,
    pub vel: Vector,
    pub mass: f32,
    /// parts touching anything not of this body
    pub contact: u32,
    /// parts held up by what they touch (the push they get from it points up)
    pub support: u32,
    /// the support polygon in the ground plane (the soles of the supporting feet, else every supporting contact)
    pub poly: [Vec2; 16],
    pub poly_n: usize,
    pub poly_center: Vec2,
    /// the ground under the centre of mass: its height, its normal, and the centre of mass's height over it
    pub ground_y: f32,
    pub ground_n: Vector,
    pub height: f32,
    /// the chest's up and the head's, the chest's tilt from vertical (rad), the chest's turning (rad/s)
    pub up: Vector,
    pub head_up: Vector,
    pub tilt: f32,
    /// what each standing limb's foot carries now (N, from its contacts' impulses last step; plan.rs support_limb)
    pub foot_load: [f32; 4],
    /// what each leg's foot stands on (the body under its most loaded contact) and that pair's friction
    pub foot_on: [Option<(RigidBodyHandle, f32)>; 4],
    /// each part: seconds since it last carried the body, and its height then
    held_ago: [f32; MAX_PARTS],
    held_y: [f32; MAX_PARTS],
    /// the whole body's lean (rad): its centre of mass from upright over what holds it up (the middle of the support
    /// polygon, else of the feet). A blow to the chest whips the chest (tilt) far more than it moves the body
    pub lean: f32,
    pub spin: Vector,
    /// the centre of mass's acceleration (what the inner ear feels, gravity apart), m/s2
    pub accel: Vector,
    prev_vel: Vector,
    /// seconds since anything touched the body, and since the feet held it up
    pub airborne: f32,
    pub unsupported: f32,
    pub hits: [Hit; 8],
    pub nhits: usize,
    pub threat: Option<Threat>,
    /// time to the ground when falling free (s), or 0
    pub landing: f32,
    first: bool,
}

impl Default for Senses {
    fn default() -> Self {
        Senses {
            n: 0,
            parts: [PartState::default(); MAX_PARTS],
            com: Vector::ZERO,
            vel: Vector::ZERO,
            mass: 1.0,
            contact: 0,
            support: 0,
            poly: [Vec2::ZERO; 16],
            poly_n: 0,
            poly_center: Vec2::ZERO,
            ground_y: 0.0,
            ground_n: Vector::Y,
            height: 1.0,
            up: Vector::Y,
            head_up: Vector::Y,
            tilt: 0.0,
            lean: 0.0,
            foot_load: [0.0; 4],
            foot_on: [None; 4],
            held_ago: [f32::MAX; MAX_PARTS],
            held_y: [0.0; MAX_PARTS],
            spin: Vector::ZERO,
            accel: Vector::ZERO,
            prev_vel: Vector::ZERO,
            airborne: 0.0,
            unsupported: 0.0,
            hits: [Hit::default(); 8],
            nhits: 0,
            threat: None,
            landing: 0.0,
            first: true,
        }
    }
}

impl Senses {
    /// Reads the body and its surroundings. `bodies`/`colliders`: the parts' (one collider each); `owner`: this
    /// creature's index, so its own parts are not mistaken for the world.
    pub fn update(&mut self, world: &World, plan: &BodyPlan, bodies: &[RigidBodyHandle], colliders: &[ColliderHandle], owner: u32, dt: f32) {
        let n = bodies.len().min(MAX_PARTS);
        self.n = n;
        let (mut com, mut mom, mut mass) = (Vector::ZERO, Vector::ZERO, 0.0);
        for i in 0..n {
            let b = &world.w.bodies[bodies[i]];
            let mp = b.mass_properties().local_mprops;
            let pi = mp.principal_inertia();
            let s = &mut self.parts[i];
            s.pos = b.translation();
            s.rot = *b.rotation();
            s.com = b.center_of_mass();
            s.vel = b.linvel();
            s.angvel = b.angvel();
            s.mass = b.mass();
            s.inertia = (pi.x + pi.y + pi.z) / 3.0;
            com += s.com * s.mass;
            mom += s.vel * s.mass;
            mass += s.mass;
        }
        self.mass = mass.max(1e-3);
        self.com = com / self.mass;
        let vel = mom / self.mass;
        self.accel = if self.first { Vector::ZERO } else { (vel - self.prev_vel) / dt };
        self.prev_vel = vel;
        self.vel = vel;
        self.first = false;

        // ---- touch: which parts touch the world, which are held up by it; the soles of supporting feet
        self.contact = 0;
        self.support = 0;
        self.foot_load = [0.0; 4];
        self.foot_on = [None; 4];
        let mut pts = [Vec2::ZERO; 16];
        let mut np = 0;
        let mut loose = [Vec2::ZERO; 16];
        let mut nl = 0;
        // (support is load, not touch: Rapier keeps a contact active a little before it meets and after it parts, so a
        // foot lifted off the ground still "touched" it: the balance kept counting a swinging foot as down)
        let carry_min = SUPPORT_SHARE * self.mass * 9.81;
        for i in 0..n {
            let ch = colliders[i];
            let mut load = 0.0f32;
            let mut nl_part = nl;
            let mut on: Option<(RigidBodyHandle, f32)> = None;
            let mut on_j = 0.0f32;
            for pair in world.w.narrow_phase.contact_pairs_with(ch) {
                if !pair.has_any_active_contact() {
                    continue;
                }
                let me1 = pair.collider1 == ch;
                let other = if me1 { pair.collider2 } else { pair.collider1 };
                let Some(oc) = world.w.colliders.get(other) else { continue };
                if ud_owner(oc.user_data) == owner && owner != NONE && crate::world::ud_okind(oc.user_data) == crate::world::O_CREATURE {
                    continue;
                }
                for m in pair.manifolds() {
                    if m.points.is_empty() {
                        continue;
                    }
                    // (touching: a point within a few millimetres, or pushing)
                    if m.points.iter().any(|p| p.dist <= TOUCH_DIST || p.data.impulse > 0.0) {
                        self.contact |= 1 << i;
                    }
                    // (the push the part gets from the other points along -normal when the part is collider 1)
                    let up = if me1 { -m.data.normal.y } else { m.data.normal.y };
                    if up > 0.55 {
                        let j: f32 = m.points.iter().map(|p| p.data.impulse).sum();
                        load += j * up / dt;
                        if j > on_j {
                            if let Some(b) = oc.parent() {
                                on_j = j;
                                let mine = world.w.colliders.get(ch).map_or(1.0, |c| c.friction());
                                on = Some((b, mine.min(oc.friction())));
                            }
                        }
                        if j > 0.0 && nl_part < 16 {
                            let c1 = if me1 { world.w.colliders.get(ch) } else { world.w.colliders.get(other) };
                            if let Some(c1) = c1 {
                                loose[nl_part] = xz(c1.position().transform_point(m.points[0].local_p1));
                                nl_part += 1;
                            }
                        }
                    }
                }
            }
            if load > carry_min {
                self.support |= 1 << i;
                nl = nl_part;
                self.held_ago[i] = 0.0;
                self.held_y[i] = self.parts[i].pos.y;
            } else {
                self.held_ago[i] += dt;
                if self.held_ago[i] < SUPPORT_HOLD && self.parts[i].pos.y - self.held_y[i] < SUPPORT_RISE {
                    self.support |= 1 << i;
                }
            }
            if let Some(leg) = (0..super::plan::SUPPORT_LIMBS).find(|&k| plan.support_limb(k).and_then(|l| l.last()) == Some(&i)) {
                if leg < 4 {
                    self.foot_load[leg] = load;
                    self.foot_on[leg] = on;
                }
            }
        }
        // the soles of supporting feet (flat enough), as the support polygon; else what touches
        for leg in plan.limbs.legs.iter() {
            let Some(&f) = leg.last() else { continue };
            if self.support & (1 << f) == 0 || plan.parts[f].role != Role::Foot {
                continue;
            }
            let s = &self.parts[f];
            let half_w = plan.foot_width * 0.5;
            let heel = -plan.foot_len * plan.ankle_along;
            let toe = plan.foot_len * (1.0 - plan.ankle_along);
            for (x, z) in [(-half_w, heel), (half_w, heel), (half_w, toe), (-half_w, toe)] {
                if np < 16 {
                    pts[np] = xz(s.pos + s.rot * Vector::new(x, -plan.ankle_height, z));
                    np += 1;
                }
            }
        }
        let use_pts = if np > 0 { &pts[..np] } else { &loose[..nl] };
        self.poly_n = hull(use_pts, &mut self.poly);
        self.poly_center = if self.poly_n > 0 { super::pose::centroid(&self.poly[..self.poly_n]) } else { xz(self.com) };

        // ---- the ground under the centre of mass
        let filter = QueryFilter::default().groups(crate::world::groups(G_ALL, crate::world::G_STATIC | crate::world::G_PROP | crate::world::G_VEHICLE));
        let ray = Ray::new(self.com + Vector::new(0.0, 0.2, 0.0), Vector::NEG_Y);
        if let Some((_, hit)) = world.w.cast_ray_and_get_normal(&ray, 60.0, true, filter) {
            self.ground_y = self.com.y + 0.2 - hit.time_of_impact;
            self.ground_n = hit.normal;
        } else {
            self.ground_y = self.com.y - 60.0;
            self.ground_n = Vector::Y;
        }
        self.height = self.com.y - self.ground_y;

        // ---- the vestibular sense
        let chest = plan.limbs.spine.last().copied().unwrap_or(0);
        let head = plan.limbs.head.last().copied().unwrap_or(chest);
        self.up = self.parts[chest].rot * Vector::Y;
        self.head_up = self.parts[head].rot * Vector::Y;
        self.tilt = self.up.y.clamp(-1.0, 1.0).acos();
        let base = if self.poly_n > 0 {
            Vector::new(self.poly_center.x, self.ground_y, self.poly_center.y)
        } else {
            let feet = plan.limbs.legs.iter().filter_map(|l| l.last());
            let (mut sum, mut k) = (Vector::ZERO, 0.0f32);
            for &f in feet {
                sum += self.parts[f].pos;
                k += 1.0;
            }
            if k > 0.0 { Vector::new(sum.x / k, self.ground_y, sum.z / k) } else { Vector::new(self.com.x, self.ground_y, self.com.z) }
        };
        let d = self.com - base;
        self.lean = if d.length_squared() > 1e-8 { (d.y / d.length()).clamp(-1.0, 1.0).acos() } else { 0.0 };
        self.spin = self.parts[chest].angvel;

        self.airborne = if self.contact == 0 { self.airborne + dt } else { 0.0 };
        // (any standing limb's foot: a four-legged body on its front paws alone is supported, not falling)
        let feet_support = (0..crate::creature::plan::SUPPORT_LIMBS).filter_map(|k| plan.support_limb(k)?.last()).any(|&f| self.support & (1 << f) != 0);
        self.unsupported = if feet_support { 0.0 } else { self.unsupported + dt };
        // time to fall the height (ballistic)
        self.landing = if self.contact == 0 {
            let (h, v) = (self.height.max(0.0), self.vel.y);
            (v + (v * v + 2.0 * 9.81 * h).sqrt()) / 9.81
        } else {
            0.0
        };
    }

    /// A hit on one of the parts (sim.rs hands them over from the step's impacts).
    pub fn hit(&mut self, h: Hit) {
        if self.nhits < self.hits.len() {
            self.hits[self.nhits] = h;
            self.nhits += 1;
        } else if let Some(min) = self.hits.iter_mut().min_by(|a, b| a.impulse.total_cmp(&b.impulse)) {
            if min.impulse < h.impulse {
                *min = h;
            }
        }
    }

    /// The most pressing thing coming at the body within `radius`: the dynamic body whose closest approach to the body's
    /// centre line (within its height) is soonest, nearer than its own size plus half a metre, in under 1.2 s.
    pub fn look(&mut self, world: &World, owner: u32, radius: f32, top: f32) {
        self.threat = None;
        let center = self.com;
        let shape = Ball::new(radius);
        let pose = Pose::from_translation(center);
        let mut best: Option<Threat> = None;
        for (c, col) in world.w.intersect_shape(pose, &shape, QueryFilter::exclude_fixed()).take(32) {
            if crate::world::ud_okind(col.user_data) == crate::world::O_CREATURE && ud_owner(col.user_data) == owner {
                continue;
            }
            let _ = c;
            let Some(b) = col.parent().and_then(|p| world.w.bodies.get(p)) else { continue };
            let rel_v = b.linvel() - self.vel;
            let speed = rel_v.length();
            if speed < 1.5 {
                continue;
            }
            let p = b.center_of_mass();
            let d = p - center;
            // closest approach in the ground plane, and when
            let (dxz, vxz) = (Vec2::new(d.x, d.z), Vec2::new(rel_v.x, rel_v.z));
            let vv = vxz.length_squared().max(1e-6);
            let t = (-dxz.dot(vxz) / vv).max(0.0);
            let miss = (dxz + vxz * t).length();
            let y_then = p.y + rel_v.y * t;
            let size = col.shape().compute_local_bounding_sphere().radius;
            if t > 1.2 || miss > size + 0.5 || y_then < self.ground_y - 0.2 || y_then > self.ground_y + top + 0.3 {
                continue;
            }
            if best.map_or(true, |bt| t < bt.ttc) {
                best = Some(Threat { item: ud_item(col.user_data), at: p + rel_v * t, ttc: t, miss, speed, vel: b.linvel(), mass: b.mass(), size });
            }
        }
        self.threat = best;
    }

    /// how far the capture point is inside the support polygon (negative: outside), and the point itself
    pub fn capture(&self) -> (f32, Vec2) {
        let w0 = (9.81 / self.height.max(0.3)).sqrt();
        let cp = xz(self.com) + xz(self.vel) / w0;
        let (d, _) = inside(&self.poly[..self.poly_n], cp);
        (d, cp)
    }
}
