// Loose bodies: what a crash knocks loose (a street light, a sign, a bollard, a palm, a kiosk: statics.rs keeps them
// fixed until then), and the boxes and balls dropped to test the collision world (`?game=1&phys=drop`, the dev drop
// key). A fixed pool: when it is full the oldest goes; a piece of street furniture lies where it fell for a while and
// is then cleared (the city does not grow it back this session: lib.rs keeps where it stood).
use crate::layout::{BOX_CAP, BOX_OFF, BOX_REC, S_NBOX};
use crate::world::{groups, Phys, G_ALL, G_DEBRIS, G_PROP};
use rapier3d::prelude::*;

/// a loose body's record: kind (0 a box, 1 a ball, 2 a test's wall, 3 a head load, 10 + the furniture's type), its size (half extent or radius; a
/// piece of furniture's height; a tree's scale), its variant, how far its body's centre is above the model's base, and
/// a tree's two bytes more
#[derive(Clone, Copy)]
struct Loose {
    body: RigidBodyHandle,
    kind: u16,
    size: f32,
    variant: f32,
    base: f32,
    /// seconds it has been loose
    age: f32,
    /// a tree's two bytes of look (statics.rs tag_tree), for drawing it
    more: f32,
    /// (a crash's piece, its first moments) the groups it meets once clear of the fixed props it broke from; 0 none
    ghost: u32,
}
/// how long a crash's piece passes through the fixed props (walls, a jersey unit's whole shape) it broke from (s)
const GHOST: f32 = 0.25;

/// furniture, a head load knocked off someone's head (KIND_LOAD) and a helmet (KIND_HELMET) lie this long before they
/// are cleared (s)
const LIFE: f32 = 45.0;
/// a loose body's kind: a head load (traffic.rs drop_loads), its record's size the person's slot it fell from, its
/// variant theirs, its base a number of its own, its more their skeleton (src/game/draw.ts draws it with their model)
pub const KIND_LOAD: u16 = 3;
/// an okada rider's helmet off their head as they are thrown (traffic.rs throw_rider), its record's size the bike's slot,
/// its variant the bike's model, its base a number of its own (src/game/draw.ts draws it with the bike model's helmet)
pub const KIND_HELMET: u16 = 4;
/// a vehicle's outside mirror broken off (lids.rs mirror_off): its size the vehicle's slot, its variant the model, its more the side (0 left, 1 right)
pub const KIND_MIRROR: u16 = 5;
/// a vehicle's wheel come off (health.rs wheel_off): its size the vehicle's slot, its variant the model, its more which wheel (0 front left, 1 front right, 2 rear left, 3
/// rear right); its middle at the body's, its axle the body's own z, so it is drawn by the record's turn and nothing more
pub const KIND_WHEEL: u16 = 6;
/// a bonnet or a boot torn off (health.rs lid_off): its size the vehicle's slot, its variant the model, its more the lid (0 the bonnet, 1 the boot); the body's middle is
/// half way from its hinge to its free edge as it is shut (lids.rs torn), and the body is turned as the vehicle was, and as far as the lid stood open
pub const KIND_LID: u16 = 7;
/// how fast a head load resting on its side is tipped flat (rad/s: enough to carry its middle over its edge)
const TIP_SPIN: f32 = 6.0;
/// no loose body turns faster than this (rad/s, two turns a second): a pole pinned against a car's nose was spun about
/// its length at a hundred
const MAX_SPIN: f32 = 12.0;
/// but a wheel rolls: at 27 m/s a car's turns at 87
const WHEEL_SPIN: f32 = 110.0;
/// how long a wheel or a lid passes through vehicles (its own has it in its body still) and the fixed props (s)
const APART: f32 = 0.5;

/// A bus shelter's height (m), and its shape as src/render/shelters.ts models it (the road towards -z, its back
/// panel along +z, the small side at +x, the large side's posts at -x): the back, the two ends, the seat and the roof,
/// centred on half its height as the other primitives are on theirs (src/gen/collide.ts puts it there). Nothing stands
/// at its front: a car that comes in under the roof meets the seat and the back.
pub const SHELTER_H: f32 = 2.62;
pub fn shelter() -> SharedShape {
    let at = |x: f32, y: f32, z: f32| Pose::from_translation(Vector::new(x, y - SHELTER_H * 0.5, z));
    SharedShape::compound(vec![
        (at(0.0, 1.2, 0.62), SharedShape::cuboid(2.2, 1.2, 0.06)),
        (at(1.85, 1.2, 0.02), SharedShape::cuboid(0.06, 1.2, 0.6)),
        (at(-1.9, 1.25, 0.0), SharedShape::cuboid(0.06, 1.25, 0.62)),
        (at(0.0, 0.45, 0.37), SharedShape::cuboid(1.8, 0.03, 0.2)),
        (at(0.0, 2.52, -0.05), SharedShape::cuboid(2.2, 0.06, 0.95)),
    ])
}

/// A medium billboard (src/render/props.ts billboard: a 6 x 3 m board from 3.2 m up on two legs 4 m apart, its width
/// along x) as one shape, centred on half its height as src/gen/collide.ts puts it. It used to be one capsule at its
/// middle: a car driven under the board between the legs met a pole that is not drawn, and the legs let it through.
pub const BILLBOARD_H: f32 = 6.2;
pub fn billboard() -> SharedShape {
    let at = |x: f32, y: f32| Pose::from_translation(Vector::new(x, y - BILLBOARD_H * 0.5, 0.0));
    SharedShape::compound(vec![
        (at(-2.0, 1.6), SharedShape::cuboid(0.09, 1.6, 0.09)),
        (at(2.0, 1.6), SharedShape::cuboid(0.09, 1.6, 0.09)),
        (at(0.0, 4.7), SharedShape::cuboid(3.0, 1.5, 0.175)),
    ])
}

/// A direction board on two posts (src/render/signs/signs.ts board2, board3: `hw` half its width along x, its plate
/// from `b0` to `b0 + h` up, the posts at 0.68 of its half width each side, 6 cm round, 8 cm behind its face), centred
/// on half its height.
pub fn board(hw: f32, b0: f32, h: f32) -> SharedShape {
    let top = b0 + h;
    let at = |x: f32, y: f32, z: f32| Pose::from_translation(Vector::new(x, y - top * 0.5, z));
    SharedShape::compound(vec![
        (at(-hw * 0.68, top * 0.5, 0.08), SharedShape::cylinder(top * 0.5, 0.06)),
        (at(hw * 0.68, top * 0.5, 0.08), SharedShape::cylinder(top * 0.5, 0.06)),
        (at(0.0, b0 + h * 0.5, 0.03), SharedShape::cuboid(hw, h * 0.5, 0.03)),
    ])
}

/// What stands out at the top of a piece of street furniture (src/render/props.ts PROP), as shapes in its body's frame
/// (y up, the centre of its pole at the origin, its top `top` above; its heading, the way its arm or face looks, along
/// -z; a signal mast's arm along +x, as src/traffic/signalPoles.ts turns it): a light's arm, a sign's plate, a mast's
/// arm, a pole's cross-arm, a palm's crown. Without them a knocked-down pole was a bare thin capsule: almost nothing
/// against turning about its length and nothing to stop it rolling, so its lamp arm whirled round on the road like a
/// fan's blade (Kobina, 25 Oct 2026). With them it lies on its arm or plate, as the model does.
pub fn crown(ty: u32, variant: u32, top: f32) -> Vec<(Pose, SharedShape)> {
    let at = |x: f32, y: f32, z: f32| Pose::from_translation(Vector::new(x, y, z));
    let bar = |hx: f32, hy: f32, hz: f32| SharedShape::cuboid(hx, hy, hz);
    match ty {
        0 => vec![(at(0.0, top - 0.25, -1.0), bar(0.06, 0.06, 1.0))],
        1 => vec![(at(0.0, top - 0.25, 0.0), bar(0.06, 0.06, 2.0))],
        2 => vec![(at(0.0, top - 0.3, -0.8), bar(0.06, 0.06, 0.8)), (at(0.0, top - 0.1, 0.0), bar(0.45, 0.03, 0.35))],
        3 | 4 => vec![(at(0.0, top - 0.4, 0.0), bar(0.9, 0.05, 0.05))],
        5 if variant < 3 => {
            // (src/render/kit/poles.ts OVER: the arm at 6.6 m, 2.5 + 2.2 a set after the first, and 0.7 more; the
            // mast's capsule is 7 m)
            let len = 2.5 + 2.2 * (variant as f32 + 1.0) + 0.7;
            vec![(at(len * 0.5, top - 0.4, 0.0), bar(len * 0.5, 0.08, 0.08))]
        }
        5 => vec![(at(0.0, top - 0.95, 0.0), bar(0.3, 0.45, 0.3))],
        6..=8 => vec![(at(0.0, top - 0.45, 0.0), bar(0.4, 0.4, 0.03))],
        9 => vec![(at(0.0, top - 0.2, 0.0), bar(0.6, 0.15, 0.03))],
        10 => vec![(at(0.0, top - 0.35, 0.0), bar(0.25, 0.3, 0.03))],
        18 => vec![(at(0.0, top - 0.5, 0.0), bar(1.5, 0.1, 0.1)), (at(0.0, top - 0.5, 0.0), bar(0.1, 0.1, 1.5))],
        // (a sign of the signs' renderer's own, its shape in the variant's low bits (lib.rs ROADSIGN): an overhead
        // board's cantilever, src/render/signs/signs.ts, its mast 7.5 m with the arm at 6.6 m reaching 7.9 m and the
        // 5 x 2.04 m board under it 2.6 to 7.6 m out; a plate on a post as the city's signs above)
        t if t == crate::ROADSIGN => match variant & 7 {
            7 => vec![(at(3.95, top - 0.9, 0.0), bar(3.95, 0.08, 0.08)), (at(5.1, top - 2.27, 0.0), bar(2.5, 1.02, 0.03))],
            0..=2 => vec![(at(0.0, top - 0.45, 0.0), bar(0.4, 0.4, 0.03))],
            3 => vec![(at(0.0, top - 0.35, 0.0), bar(0.25, 0.3, 0.03))],
            4 => vec![(at(0.0, top - 0.2, 0.0), bar(0.6, 0.15, 0.03))],
            _ => Vec::new(),
        },
        _ => Vec::new(),
    }
}

pub struct Props {
    bodies: Vec<Loose>,
    next: usize,
    seed: u32,
    /// wheels and lids among them (health.rs parts_off looks at them only while there are any)
    pub parts: u32,
}

impl Props {
    pub fn new() -> Self {
        Props { bodies: Vec::with_capacity(BOX_CAP), next: 0, seed: 0x9e37_79b9, parts: 0 }
    }

    /// The street furniture knocked loose (kind 10 and over: a pole, a street light, a signal, a sign, a palm, a kiosk),
    /// for the street's obstacles (traffic.rs traffic_obstacles): what the street's vehicles and walkers go round. Not the
    /// test boxes, head loads or helmets: walked over and driven over
    pub fn furniture(&self) -> impl Iterator<Item = RigidBodyHandle> + '_ {
        self.bodies.iter().filter(|l| l.kind >= 10).map(|l| l.body)
    }

    fn rand(&mut self) -> f32 {
        // xorshift: a spread of sizes and spins, not statistics
        self.seed ^= self.seed << 13;
        self.seed ^= self.seed >> 17;
        self.seed ^= self.seed << 5;
        (self.seed >> 8) as f32 / 16_777_216.0
    }

    /// `l` kept (the oldest given up past BOX_CAP); where it went
    fn keep(&mut self, ph: &mut Phys, l: Loose) -> usize {
        if self.bodies.len() < BOX_CAP {
            self.bodies.push(l);
            self.bodies.len() - 1
        } else {
            let at = self.next;
            let old = self.bodies[at].body;
            ph.w.remove_body(old);
            self.bodies[at] = l;
            self.next = (self.next + 1) % BOX_CAP;
            at
        }
    }

    /// a box (kind 0) or a ball (1) of about half a metre, at a physics point, turning a little
    pub fn drop(&mut self, ph: &mut Phys, kind: u8, at: Vector) {
        let s = 0.3 + self.rand() * 0.5;
        let spin = Vector::new(self.rand() - 0.5, self.rand() - 0.5, self.rand() - 0.5) * 4.0;
        let body = RigidBodyBuilder::dynamic().translation(at).angvel(spin).ccd_enabled(true).build();
        let h = ph.w.bodies.insert(body);
        let c = if kind == 0 { ColliderBuilder::cuboid(s, s, s) } else { ColliderBuilder::ball(s) };
        ph.w.colliders.insert_with_parent(
            c.density(300.0).friction(0.7).restitution(0.25).collision_groups(groups(G_DEBRIS, G_ALL)).build(),
            h,
            &mut ph.w.bodies,
        );
        let _ = self.keep(ph, Loose { body: h, kind: kind as u16, size: s, variant: 0.0, base: 0.0, age: 0.0, more: 0.0, ghost: 0 });
    }

    /// A wall for a test (kind 2): a fixed box of half extents `half`, its middle at `at`, turned `yaw` about up; drawn
    /// as the boxes are, stretched
    pub fn wall(&mut self, ph: &mut Phys, at: Vector, half: Vector, yaw: f32) {
        let body = RigidBodyBuilder::fixed().pose(Pose::from_parts(at, Rotation::from_rotation_y(yaw))).build();
        let h = ph.w.bodies.insert(body);
        ph.w.colliders.insert_with_parent(
            ColliderBuilder::cuboid(half.x, half.y, half.z).friction(0.8).restitution(0.1).collision_groups(groups(crate::world::G_BUILDING, G_ALL)).build(),
            h,
            &mut ph.w.bodies,
        );
        let _ = self.keep(ph, Loose { body: h, kind: 2, size: half.x, variant: half.y, base: half.z, age: 0.0, more: 0.0, ghost: 0 });
    }

    /// everything loose gone (a test's clean slate), the street furniture too
    pub fn clear(&mut self, ph: &mut Phys) {
        for l in self.bodies.drain(..) {
            ph.w.remove_body(l.body);
        }
        self.next = 0;
    }

    /// A piece of street furniture knocked loose: `shape` as it stood (its centre at `at`, turned `rot`), of `mass`
    /// kg, moving at `vel` and turning at `spin`; `kind` 10 + its type, its variant, its height and how far its centre
    /// is above its base (for drawing its model).
    #[allow(clippy::too_many_arguments)]
    /// `meets`: the groups it collides with (all; a fallen tree not the vehicles' bodies: their wheels ride over it)
    /// `damping`: how much its turning is held back (0.3 a pole; a tree's branches drag far more)
    pub fn loose(&mut self, ph: &mut Phys, shape: SharedShape, local: Pose, at: Vector, rot: Rotation, mass: f32, vel: Vector, spin: Vector, kind: u16, variant: f32, height: f32, base: f32, more: f32, meets: u32, damping: f32) {
        let body = RigidBodyBuilder::dynamic().pose(Pose::from_parts(at, rot)).linvel(vel).angvel(spin).ccd_enabled(true).angular_damping(damping).build();
        let h = ph.w.bodies.insert(body);
        ph.w.colliders.insert_with_parent(
            ColliderBuilder::new(shape).position(local).mass(mass).friction(0.7).restitution(0.15).collision_groups(groups(G_DEBRIS, meets)).build(),
            h,
            &mut ph.w.bodies,
        );
        let _ = self.keep(ph, Loose { body: h, kind, size: height, variant, base, age: 0.0, more, ghost: 0 });
    }
    #[allow(clippy::too_many_arguments)]
    fn loose_at(&mut self, ph: &mut Phys, shape: SharedShape, at: Vector, rot: Rotation, mass: f32, vel: Vector, spin: Vector, kind: u16, variant: f32, height: f32, more: f32, meets: u32, ghost: u32) {
        let body = RigidBodyBuilder::dynamic().pose(Pose::from_parts(at, rot)).linvel(vel).angvel(spin).ccd_enabled(true).angular_damping(0.4).build();
        let h = ph.w.bodies.insert(body);
        ph.w.colliders.insert_with_parent(
            ColliderBuilder::new(shape).mass(mass).friction(0.7).restitution(0.15).collision_groups(groups(G_DEBRIS, meets)).build(),
            h,
            &mut ph.w.bodies,
        );
        let _ = self.keep(ph, Loose { body: h, kind, size: height, variant, base: 0.0, age: 0.0, more, ghost });
    }

    /// A crash's piece (lib.rs fracture): as `loose`, but for its first GHOST seconds it passes through the fixed props
    /// (the walls' meshes and a jersey unit's shape are whole until the walls job's are back; a piece starts inside them),
    /// then meets `meets`
    #[allow(clippy::too_many_arguments)]
    pub fn piece(&mut self, ph: &mut Phys, shape: SharedShape, at: Vector, rot: Rotation, mass: f32, vel: Vector, spin: Vector, kind: u16, variant: f32, height: f32, more: f32, meets: u32) {
        self.loose_at(ph, shape, at, rot, mass, vel, spin, kind, variant, height, more, meets & !G_PROP, meets);
    }

    /// A wheel or a lid off a vehicle (KIND_WHEEL, KIND_LID): `shape` placed `local` in a body at `at` turned `rot`, which meets no fixed prop for its first moments (nor a vehicle, unless it
    /// is `clear` of its own already), then all but people
    #[allow(clippy::too_many_arguments)]
    pub fn part(&mut self, ph: &mut Phys, shape: SharedShape, local: Pose, at: Vector, rot: Rotation, mass: f32, vel: Vector, spin: Vector, kind: u16, model: f32, slot: f32, which: f32, clear: bool) {
        let meets = G_ALL & !(crate::world::G_RAGDOLL | crate::world::G_CHAR | crate::world::G_SENSOR | crate::world::G_PEDS);
        let wheel = kind == KIND_WHEEL;
        let body = RigidBodyBuilder::dynamic().pose(Pose::from_parts(at, rot)).linvel(vel).angvel(spin).ccd_enabled(true).angular_damping(if wheel { 0.12 } else { 0.5 }).build();
        let h = ph.w.bodies.insert(body);
        ph.w.colliders.insert_with_parent(
            ColliderBuilder::new(shape).position(local).mass(mass).friction(if wheel { 0.9 } else { 0.5 }).restitution(if wheel { 0.4 } else { 0.1 })
                .collision_groups(groups(G_DEBRIS, meets & !(G_PROP | if clear { 0 } else { crate::world::G_VEHICLE | crate::world::G_TRAFFIC }))).build(),
            h,
            &mut ph.w.bodies,
        );
        let _ = self.keep(ph, Loose { body: h, kind, size: slot, variant: model, base: 0.0, age: 0.0, more: which, ghost: meets });
        self.parts += 1;
    }
    /// the vehicles' parts that lie nearly still and have not lain long (a second to twelve): their bodies, and their vehicle's slot
    pub fn young(&self, ph: &Phys) -> impl Iterator<Item = (RigidBodyHandle, usize)> + use<> {
        let mut out = [None; 12];
        let lie = self.bodies.iter().filter(|l| (l.kind == KIND_WHEEL || l.kind == KIND_LID) && (0.9..12.0).contains(&l.age))
            .filter(|l| ph.w.bodies.get(l.body).is_some_and(|b| b.linvel().length_squared() < 0.6));
        for (o, l) in out.iter_mut().zip(lie) { *o = Some((l.body, l.size as usize)); }
        out.into_iter().flatten()
    }

    /// everything loose within `r` of `at` thrown out and up from it by a blast, `push` m/s beside it (health.rs blast)
    pub fn blown(&self, ph: &mut Phys, at: Vector, r: f32, push: f32) {
        for l in self.bodies.iter().filter(|l| l.kind != 2) {
            let Some(b) = ph.w.bodies.get_mut(l.body) else { continue };
            let d = b.translation() - at;
            let f = 1.0 - d.length() / r;
            if f > 0.0 {
                // (what is light goes further: a pole a little, a wheel a long way)
                let v = (d.normalize_or(Vector::Y) + Vector::Y * 0.6) * (push * f * f * (60.0 / b.mass().max(1.0)).clamp(0.15, 2.0));
                b.set_linvel(b.linvel() + v, true);
                b.set_angvel(b.angvel() + Vector::new(v.z, 0.0, -v.x) * 0.6, true);
            }
        }
    }

    /// each loose body of `kind`: which part it is, and where
    #[cfg(test)]
    pub fn each<'a>(&'a self, ph: &'a Phys, kind: u16) -> impl Iterator<Item = (f32, Pose)> + 'a {
        self.bodies.iter().filter(move |l| l.kind == kind).filter_map(|l| ph.w.bodies.get(l.body).map(|b| (l.more, *b.position())))
    }
    /// how many loose bodies of `kind` there are
    pub fn count(&self, kind: u16) -> usize {
        self.bodies.iter().filter(|l| l.kind == kind).count()
    }
    /// where the last loose body of `kind` is, and how it goes
    pub fn last(&self, ph: &Phys, kind: u16) -> Option<(Vector, Vector)> {
        self.bodies.iter().rev().find(|l| l.kind == kind).and_then(|l| ph.w.bodies.get(l.body)).map(|b| (b.translation(), b.linvel()))
    }

    /// the furniture that has lain long enough goes
    pub fn age(&mut self, ph: &mut Phys, dt: f32) {
        let mut i = 0;
        self.parts = 0;
        while i < self.bodies.len() {
            let l = &mut self.bodies[i];
            l.age += dt;
            self.parts += (l.kind == KIND_WHEEL || l.kind == KIND_LID) as u32;
            if let Some(b) = ph.w.bodies.get_mut(l.body) {
                let w = b.angvel();
                let most = if l.kind == KIND_WHEEL { WHEEL_SPIN } else { MAX_SPIN };
                if w.length_squared() > most * most {
                    b.set_angvel(w * (most / w.length()), true);
                }
                // a head load come to rest on its side or an edge (a basin standing like a wheel): tipped onto its top or
                // its bottom, whichever is nearer, as its goods would take it
                if l.kind == KIND_LOAD {
                    let up = b.rotation() * Vector::Y;
                    if up.y.abs() < 0.85 && b.linvel().length_squared() < 0.25 && w.length_squared() < 1.0 {
                        let axis = up.cross(if up.y >= 0.0 { Vector::Y } else { -Vector::Y }).normalize_or_zero();
                        b.set_angvel(axis * TIP_SPIN, true);
                    }
                }
                // (and a bonnet on its edge: a thin plate does not stand)
                if l.kind == KIND_LID && l.age < 15.0 && b.linvel().length_squared() < 0.1 && w.length_squared() < 0.3 {
                    let thin = ph.w.colliders.get(b.colliders()[0]).and_then(|c| c.shape().as_cuboid()).map_or(Vector::Y, |c| if c.half_extents.x < c.half_extents.y { Vector::X } else { Vector::Y });
                    let up = b.rotation() * thin;
                    if up.y.abs() < 0.5 { b.set_angvel(up.cross(if up.y >= 0.0 { Vector::Y } else { -Vector::Y }).normalize_or_zero() * 3.0, true); }
                }
            }
            // (a crash's piece clear of what it broke from: it meets the fixed props again)
            if l.ghost != 0 && l.age > if l.kind == KIND_WHEEL || l.kind == KIND_LID { APART } else { GHOST } {
                if let Some(b) = ph.w.bodies.get(l.body) {
                    let cols: Vec<_> = b.colliders().to_vec();
                    for c in cols {
                        if let Some(c) = ph.w.colliders.get_mut(c) {
                            c.set_collision_groups(groups(G_DEBRIS, l.ghost));
                        }
                    }
                }
                l.ghost = 0;
            }
            if (l.kind >= 10 || l.kind == KIND_LOAD || l.kind == KIND_HELMET || (KIND_MIRROR..=KIND_LID).contains(&l.kind)) && l.age > LIFE {
                ph.w.remove_body(l.body);
                self.bodies.swap_remove(i);
                if self.next >= self.bodies.len() {
                    self.next = 0;
                }
                continue;
            }
            i += 1;
        }
    }

    pub fn write(&self, ph: &Phys, out: &mut [f32]) {
        let mut n = 0;
        for l in &self.bodies {
            let Some(b) = ph.w.bodies.get(l.body) else { continue };
            let o = BOX_OFF + n * BOX_REC;
            let t = b.translation();
            let r = b.rotation();
            out[o..o + 12].copy_from_slice(&[t.x, t.y, t.z, r.x, r.y, r.z, r.w, l.kind as f32, l.size, l.variant, l.base, l.more]);
            n += 1;
        }
        out[S_NBOX] = n as f32;
    }
}
