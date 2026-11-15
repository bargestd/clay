// The senses: what the body knows of itself and its surroundings each step, before any delay. Proprioception (every
// part's place, turn and speed; the centre of mass and its speed), the vestibular sense (the chest's and head's
// uprightness, turning and acceleration), touch (which parts touch anything, which are held up by what they touch,
// and the hits this step), the ground (its height and slope under the body and under each sole, the support polygon
// of the feet on it, and the ground at a few places the nerves ask about: where a foot will come down, what lies on
// its way), sight (the most pressing thing coming at the body: when and where it will hit), and, while it falls,
// staggers or teeters, what is within an arm's reach to catch itself on (reach_around: a wall to push on, a rail, a
// post or an edge to hold).
//
// Cost: one pass over the parts and their contact pairs, a ray under the body, a ray under each sole and each place
// asked about that moved more than FEEL_MOVED since its last (none for a body standing still), one shape query for
// threats (a few colliders), and while it needs one, one shape query round the chest for holds; nothing allocated.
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
/// places on the ground the nerves may ask about a step (Nerves::asks)
pub const PROBES: usize = 4;
/// a ray for the ground under a sole starts this far above its ankle and reaches this far below (m, any body)
const FEEL_ABOVE: f32 = 0.6;
const FEEL_BELOW: f32 = 1.5;
/// a sole or an asked place is felt again once it has moved this far (m) since it last was
const FEEL_MOVED: f32 = 0.01;
/// holds (reach_around): within this of a shoulder (m, the reference adult's: the arm's 0.62 m to the palm, and a little
/// for the body still coming towards it); no lower than LOW over the ground (the ground itself is the fall's to catch);
/// thin enough to close a hand round at GRIP_THICK (a radius or a half thickness, m), or an edge (a box's point within
/// EDGE_NEAR of two of its faces: a ledge, a wall's top, a car roof's edge); a dynamic thing lighter than HOLD_MASS (kg)
/// gives no hold (a crate is knocked over, not leant on)
const REACH: f32 = 0.75;
const LOW: f32 = 0.5;
const GRIP_THICK: f32 = 0.06;
const EDGE_NEAR: f32 = 0.03;
const HOLD_MASS: f32 = 40.0;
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
    /// what hit is fixed (the ground, a wall): a fall's landing, not a blow from something moving
    pub fixed: bool,
}

/// Something within an arm's reach a hand could catch the body on (Senses::reach_around): a wall to push on (`grip`
/// false: the palm flat on it), or a thing thin enough to close a hand round (a rail, a post, a ledge's or a car roof's
/// edge) to hold.
#[derive(Clone, Copy, Debug)]
pub struct Hold {
    /// the point on it nearest the shoulder, and its surface's way out there (towards the shoulder)
    pub at: Vector,
    pub normal: Vector,
    pub grip: bool,
    pub item: u32,
    /// its collider, its body (RigidBodyHandle::invalid() for a collider on none), and the shoulder's distance from it (m)
    pub collider: ColliderHandle,
    pub body: RigidBodyHandle,
    pub dist: f32,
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
    /// the ground under each standing limb's sole (plan.rs support_limb): its height and normal where a ray down
    /// through the sole's middle meets it (the ground under the centre of mass when nothing does)
    pub foot_ground: [(f32, Vector); 4],
    foot_felt: [Vector; 4],
    /// the ground at the places the nerves asked about last step (`probe_at`, from Nerves::asks): its height and
    /// normal, NEG_INFINITY where nothing is under it
    pub probe: [(f32, Vector); PROBES],
    pub probe_at: [Vec2; PROBES],
    pub probe_n: usize,
    probe_felt: [Vector; PROBES],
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
    /// what each arm (left, right) could catch the body on now, found while it falls, staggers or teeters (reach_around)
    pub holds: [Option<Hold>; 2],
    /// what each hand holds (Creature's hand holds: the hold it closed on)
    pub held: [Option<Hold>; 2],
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
            foot_ground: [(0.0, Vector::Y); 4],
            foot_felt: [Vector::splat(f32::MAX); 4],
            probe: [(f32::NEG_INFINITY, Vector::Y); PROBES],
            probe_at: [Vec2::ZERO; PROBES],
            probe_n: 0,
            probe_felt: [Vector::splat(f32::MAX); PROBES],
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
            holds: [None; 2],
            held: [None; 2],
            first: true,
        }
    }
}

impl Senses {
    /// Reads the body and its surroundings. `bodies`/`colliders`: the parts' (one collider each); `owner`: this
    /// creature's index, so its own parts are not mistaken for the world.
    pub fn update(&mut self, world: &World, plan: &BodyPlan, bodies: &[RigidBodyHandle], colliders: &[ColliderHandle], owner: u32, asks: Option<&[Vec2]>, dt: f32) {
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
        self.feel_under(world);
        // (the ground under each sole and where asked; or, not feeling it, the ground under the body everywhere)
        match asks {
            Some(asks) => self.feel_ground(world, plan, asks),
            None => {
                self.foot_ground = [(self.ground_y, self.ground_n); 4];
                self.foot_felt = [Vector::splat(f32::MAX); 4];
                self.probe_n = 0;
            }
        }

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
    /// The ground under the centre of mass: its height, its normal, and the centre of mass's height over it. Also for a
    /// body placed rather than simulated (the kinematic tier).
    pub fn feel_under(&mut self, world: &World) {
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
    }

    /// The ground under each sole and at the places asked about (`asks`, xz; up to PROBES), each felt again only once
    /// it has moved FEEL_MOVED since it last was. Also for a body placed rather than simulated (the kinematic tier).
    pub fn feel_ground(&mut self, world: &World, plan: &BodyPlan, asks: &[Vec2]) {
        let filter = QueryFilter::default().groups(crate::world::groups(G_ALL, crate::world::G_STATIC | crate::world::G_PROP | crate::world::G_VEHICLE));
        let sc = plan.scale_len;
        let down = |from: Vector, reach: f32| -> Option<(f32, Vector)> {
            let ray = Ray::new(from, Vector::NEG_Y);
            world.w.cast_ray_and_get_normal(&ray, reach, true, filter).map(|(_, h)| (from.y - h.time_of_impact, h.normal))
        };
        let along = plan.foot_len * (0.5 - plan.ankle_along);
        for k in 0..super::plan::SUPPORT_LIMBS {
            let Some(&foot) = plan.support_limb(k).and_then(|l| l.last()) else { continue };
            if foot >= self.n {
                continue;
            }
            let f = &self.parts[foot];
            let sole = f.pos + f.rot * Vector::new(0.0, 0.0, along);
            if (sole - self.foot_felt[k]).length_squared() < FEEL_MOVED * FEEL_MOVED {
                continue;
            }
            // (a miss is not kept: the world's first step has no ray queries yet, and a foot kept the ground 60 m down)
            match down(sole + Vector::new(0.0, FEEL_ABOVE * sc, 0.0), (FEEL_ABOVE + FEEL_BELOW) * sc) {
                Some(g) => {
                    self.foot_felt[k] = sole;
                    self.foot_ground[k] = g;
                }
                None => {
                    self.foot_felt[k] = Vector::splat(f32::MAX);
                    self.foot_ground[k] = (self.ground_y, self.ground_n);
                }
            }
        }
        // (an asked place is felt from the height of the centre of mass: a step up ahead is below it, a ledge's foot far below)
        self.probe_n = asks.len().min(PROBES);
        for (i, &at) in asks.iter().take(PROBES).enumerate() {
            let from = Vector::new(at.x, self.com.y + 0.3 * sc, at.y);
            self.probe_at[i] = at;
            if (from - self.probe_felt[i]).length_squared() < FEEL_MOVED * FEEL_MOVED {
                continue;
            }
            self.probe[i] = down(from, 60.0).unwrap_or((f32::NEG_INFINITY, Vector::Y));
            self.probe_felt[i] = if self.probe[i].0.is_finite() { from } else { Vector::splat(f32::MAX) };
        }
    }

    /// The ground the nerves asked about nearest `at` (xz) and its distance from it, if any was asked.
    pub fn probed(&self, at: Vec2) -> Option<((f32, Vector), f32)> {
        (0..self.probe_n).map(|i| (self.probe[i], (self.probe_at[i] - at).length())).filter(|(g, _)| g.0.is_finite()).min_by(|a, b| a.1.total_cmp(&b.1))
    }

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

    /// A hand holding on (a rail, a post, an edge) at `at` (xz) is part of what holds the body up: its point joins the
    /// support polygon, so the balance settles while it holds rather than stepping against the arm.
    pub fn lean_on(&mut self, at: Vec2) {
        if self.poly_n == 0 || self.poly_n >= 16 {
            return;
        }
        let mut pts = [Vec2::ZERO; 16];
        pts[..self.poly_n].copy_from_slice(&self.poly[..self.poly_n]);
        pts[self.poly_n] = at;
        self.poly_n = hull(&pts[..self.poly_n + 1], &mut self.poly);
        self.poly_center = super::pose::centroid(&self.poly[..self.poly_n]);
    }

    /// What each arm could catch the body on (`holds`): the nearest wall, rail, post or edge within REACH of its shoulder
    /// and over LOW, ahead the way it goes (`dir`, xz) or out to that arm's side, a thing to hold preferred over a wall.
    /// One shape query round the shoulders and a point projection on each thing found; other creatures are not held.
    pub fn reach_around(&mut self, world: &World, plan: &BodyPlan, dir: Vec2) {
        self.holds = [None; 2];
        let sc = plan.scale_len;
        let reach = REACH * sc;
        let arms = &plan.limbs.arms;
        if arms[0].is_empty() || arms[1].is_empty() || arms[0][0] >= self.n || arms[1][0] >= self.n {
            return;
        }
        let shoulders = [self.parts[arms[0][0]].pos, self.parts[arms[1][0]].pos];
        let mid = (shoulders[0] + shoulders[1]) * 0.5;
        let ball = Ball::new(reach + (shoulders[0] - mid).length());
        let mut best = [f32::MAX; 2];
        for (ch, col) in world.w.intersect_shape(Pose::from_translation(mid), &ball, QueryFilter::default()).take(16) {
            let u = col.user_data;
            if col.is_sensor() || crate::world::ud_okind(u) == crate::world::O_CREATURE {
                continue;
            }
            let bh = col.parent().unwrap_or(RigidBodyHandle::invalid());
            if let Some(b) = world.w.bodies.get(bh) {
                if b.is_dynamic() && b.mass() < HOLD_MASS {
                    continue;
                }
            }
            for k in 0..2 {
                let sh = shoulders[k];
                let pr = col.shape().project_point(col.position(), sh, true);
                if pr.is_inside {
                    continue;
                }
                let d = pr.point - sh;
                let dist = d.length();
                if dist > reach || dist < 1e-3 || pr.point.y < self.ground_y + LOW * sc {
                    continue;
                }
                // (ahead the way it goes, or out to this arm's own side; not behind it)
                let side = (sh - mid).normalize_or_zero();
                let flat = xz(d).normalize_or_zero();
                let along = flat.dot(dir);
                if along < -0.2 && flat.dot(xz(side)) < 0.3 {
                    continue;
                }
                let grip = graspable(col, pr.point);
                let score = dist * (1.5 - 0.5 * along.max(0.0)) - if grip { 0.1 * sc } else { 0.0 };
                if score < best[k] {
                    best[k] = score;
                    self.holds[k] = Some(Hold { at: pr.point, normal: -d / dist, grip, item: ud_item(u), collider: ch, body: bh, dist });
                }
            }
        }
    }

    /// how far the capture point is inside the support polygon (negative: outside), and the point itself
    pub fn capture(&self) -> (f32, Vec2) {
        let w0 = (9.81 / self.height.max(0.3)).sqrt();
        let cp = xz(self.com) + xz(self.vel) / w0;
        let (d, _) = inside(&self.poly[..self.poly_n], cp);
        (d, cp)
    }
}

/// Whether a hand could close round `col` at `p` (on its surface): a ball, capsule or cylinder no thicker than
/// GRIP_THICK, a box no thicker than that one way (a rail, a plank's edge), or a box's edge (a ledge, a wall's top).
fn graspable(col: &Collider, p: Vector) -> bool {
    let sh = col.shape();
    if let Some(c) = sh.as_capsule() {
        return c.radius <= GRIP_THICK;
    }
    if let Some(c) = sh.as_cylinder() {
        return c.radius <= GRIP_THICK;
    }
    if let Some(b) = sh.as_ball() {
        return b.radius <= GRIP_THICK;
    }
    let half = sh.as_cuboid().map(|c| c.half_extents).or_else(|| sh.as_round_cuboid().map(|c| c.inner_shape.half_extents + Vector::splat(c.border_radius)));
    if let Some(h) = half {
        if h.min_element() <= GRIP_THICK {
            return true;
        }
        let l = col.position().inverse_transform_point(p);
        return (0..3).filter(|&i| l[i].abs() >= h[i] - EDGE_NEAR).count() >= 2;
    }
    false
}
