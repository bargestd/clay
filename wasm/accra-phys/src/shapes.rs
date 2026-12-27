//! The physics' own shapes as lines, to look at (docs/ENGINE-GAPS.md, "Showing physics shapes"): what the world really
//! stands on and bumps into round a place, each kind its own colour on the page (src/game/kit/shapes.ts), what is asleep
//! dimmer, and where things press on each other. For the editor and the command line: nothing asks for it in play.
//!
//! Cost: only when asked. A look over every collider's box and the lines of those within reach, up to a cap of lines.
use crate::world::{Phys, G_BUILDING, G_CHAR, G_DEBRIS, G_GROUND, G_PEDS, G_PROP, G_RAGDOLL, G_SENSOR, G_TRAFFIC, G_VEHICLE};
use crate::Game;
use rapier3d::parry::bounding_volume::{Aabb, BoundingVolume};
use rapier3d::parry::shape::TypedShape;
use rapier3d::prelude::*;
use std::collections::HashSet;
use wasm_bindgen::prelude::*;

/// a kind by its collision group, in the page's order (src/game/kit/shapes.ts KINDS)
const GROUPS: [u32; 10] = [G_GROUND, G_BUILDING, G_PROP, G_VEHICLE, G_CHAR, G_RAGDOLL, G_SENSOR, G_DEBRIS, G_TRAFFIC, G_PEDS];
/// the kind of a mark where two things press, and what is added to the kind of something asleep
pub const PRESS: u32 = 10;
pub const ASLEEP: u32 = 16;
/// floats a line's end: x, y, z from the place asked about, and its kind
pub const END: usize = 4;
/// how round a ring is drawn
const RING: usize = 16;

pub struct Lines {
    pub v: Vec<f32>,
    pub cap: usize,
    from: Vector,
    kind: f32,
}
impl Lines {
    pub fn new(from: Vector, cap: usize) -> Lines {
        Lines { v: Vec::new(), cap, from, kind: 0.0 }
    }
    fn full(&self) -> bool {
        self.v.len() >= self.cap * 2 * END
    }
    fn line(&mut self, a: Vector, b: Vector) {
        if self.full() {
            return;
        }
        let (a, b, k) = (a - self.from, b - self.from, self.kind);
        self.v.extend_from_slice(&[a.x, a.y, a.z, k, b.x, b.y, b.z, k]);
    }
    /// part of a circle about `c` in the plane of `x` and `y` (whole: `to` = 1)
    fn arc(&mut self, at: &Pose, c: Vector, x: Vector, y: Vector, to: f32) {
        let n = ((RING as f32 * to) as usize).max(2);
        let p = |i: usize| {
            let a = i as f32 / n as f32 * to * std::f32::consts::TAU;
            at.transform_point(c + x * a.cos() + y * a.sin())
        };
        for i in 0..n {
            self.line(p(i), p(i + 1));
        }
    }
    fn shape(&mut self, s: &dyn Shape, at: &Pose, near: &Aabb, seen: &mut HashSet<(u32, u32)>) {
        let (x, y, z) = (Vector::X, Vector::Y, Vector::Z);
        // the place asked about in the shape's own frame: a mesh gives only its triangles there
        let local = near.transform_by(&at.inverse());
        match s.as_typed_shape() {
            TypedShape::Ball(b) => {
                for (p, q) in [(x, y), (y, z), (z, x)] {
                    self.arc(at, Vector::ZERO, p * b.radius, q * b.radius, 1.0);
                }
            }
            TypedShape::Cuboid(c) => self.cuboid(at, c.half_extents),
            TypedShape::RoundCuboid(c) => self.cuboid(at, c.inner_shape.half_extents + Vector::splat(c.border_radius)),
            TypedShape::Capsule(c) => {
                let (a, b) = (c.segment.a, c.segment.b);
                let up = (b - a).normalize_or(y);
                let side = if up.x.abs() < 0.9 { x } else { z };
                let p = up.cross(side).normalize_or(z);
                let q = up.cross(p);
                let r = c.radius;
                for e in [a, b] {
                    self.arc(at, e, p * r, q * r, 1.0);
                }
                for w in [p, q] {
                    self.arc(at, b, w * r, up * r, 0.5);
                    self.arc(at, a, w * r, -up * r, 0.5);
                    for s in [r, -r] {
                        self.line(at.transform_point(a + w * s), at.transform_point(b + w * s));
                    }
                }
            }
            TypedShape::Cylinder(c) => self.tube(at, c.radius, c.radius, c.half_height),
            TypedShape::RoundCylinder(c) => self.tube(at, c.inner_shape.radius + c.border_radius, c.inner_shape.radius + c.border_radius, c.inner_shape.half_height + c.border_radius),
            TypedShape::Cone(c) => self.tube(at, c.radius, 0.0, c.half_height),
            TypedShape::ConvexPolyhedron(c) => self.hull(at, c),
            TypedShape::RoundConvexPolyhedron(c) => self.hull(at, &c.inner_shape),
            TypedShape::Triangle(t) => {
                let v = [t.a, t.b, t.c].map(|p| at.transform_point(p));
                for i in 0..3 {
                    self.line(v[i], v[(i + 1) % 3]);
                }
            }
            TypedShape::Segment(s) => self.line(at.transform_point(s.a), at.transform_point(s.b)),
            TypedShape::TriMesh(m) => {
                seen.clear();
                let (vs, is) = (m.vertices(), m.indices());
                for t in m.bvh().intersect_aabb(&local) {
                    if self.full() {
                        return;
                    }
                    let i = is[t as usize];
                    for (a, b) in [(i[0], i[1]), (i[1], i[2]), (i[2], i[0])] {
                        if seen.insert((a.min(b), a.max(b))) {
                            self.line(at.transform_point(vs[a as usize]), at.transform_point(vs[b as usize]));
                        }
                    }
                }
            }
            TypedShape::HeightField(h) => {
                let me = self;
                h.map_elements_in_local_aabb(&local, &mut |_, t| {
                    for (a, b) in [(t.a, t.b), (t.b, t.c), (t.c, t.a)] {
                        me.line(at.transform_point(a), at.transform_point(b));
                    }
                });
            }
            TypedShape::Compound(c) => {
                for (p, s) in c.shapes() {
                    self.shape(&**s, &(*at * *p), near, seen);
                }
            }
            _ => {
                let b = s.compute_local_aabb();
                self.cuboid(&(*at * Pose::from_translation(b.center())), b.half_extents());
            }
        }
    }
    fn cuboid(&mut self, at: &Pose, h: Vector) {
        let p = |i: usize| at.transform_point(Vector::new(if i & 1 > 0 { h.x } else { -h.x }, if i & 2 > 0 { h.y } else { -h.y }, if i & 4 > 0 { h.z } else { -h.z }));
        for i in 0..8usize {
            for b in [1, 2, 4] {
                if i & b == 0 {
                    self.line(p(i), p(i | b));
                }
            }
        }
    }
    fn tube(&mut self, at: &Pose, low: f32, high: f32, half: f32) {
        self.arc(at, Vector::Y * -half, Vector::X * low, Vector::Z * low, 1.0);
        if high > 0.0 {
            self.arc(at, Vector::Y * half, Vector::X * high, Vector::Z * high, 1.0);
        }
        for d in [Vector::X, Vector::Z, -Vector::X, -Vector::Z] {
            self.line(at.transform_point(d * low - Vector::Y * half), at.transform_point(d * high + Vector::Y * half));
        }
    }
    fn hull(&mut self, at: &Pose, c: &rapier3d::parry::shape::ConvexPolyhedron) {
        for e in c.edges() {
            let [a, b] = e.vertices.map(|i| at.transform_point(c.points()[i as usize]));
            self.line(a, b);
        }
    }
}

/// every shape of the kinds asked for (a bit each, in GROUPS' order; PRESS's the places things press) within `reach` of `at`
pub fn lines(ph: &Phys, at: Vector, reach: f32, kinds: u32, out: &mut Lines) {
    let near = Aabb::from_half_extents(at, Vector::splat(reach));
    let mut seen = HashSet::new();
    // (what moves first: where the cap is reached it is the city's own walls that are left out, not the player's car)
    for moving in [true, false] {
        for (_, c) in ph.w.colliders.iter() {
            let of = c.collision_groups().memberships.bits();
            let Some(k) = GROUPS.iter().position(|g| of & g != 0) else { continue };
            let body = c.parent().and_then(|b| ph.w.bodies.get(b));
            let moves = body.is_some_and(|b| !b.is_fixed());
            if kinds & (1 << k) == 0 || moves != moving || !c.is_enabled() || !c.compute_aabb().intersects(&near) {
                continue;
            }
            out.kind = (k as u32 + if body.is_some_and(|b| b.is_sleeping()) { ASLEEP } else { 0 }) as f32;
            out.shape(c.shape(), c.position(), &near, &mut seen);
            if out.full() {
                return;
            }
        }
    }
    if kinds & (1 << PRESS) != 0 {
        out.kind = PRESS as f32;
        for pair in ph.w.narrow_phase.contact_pairs() {
            let Some(c) = ph.w.colliders.get(pair.collider1) else { continue };
            for m in pair.manifolds() {
                for p in m.points.iter().filter(|p| p.data.impulse > 0.0) {
                    let q = c.position().transform_point(p.local_p1);
                    if near.contains_local_point(q) {
                        // (as long as it presses hard, to a metre)
                        out.line(q, q + m.data.normal * (0.1 + p.data.impulse * 0.004).min(1.0));
                        out.line(q - Vector::X * 0.04, q + Vector::X * 0.04);
                        out.line(q - Vector::Z * 0.04, q + Vector::Z * 0.04);
                    }
                }
            }
        }
    }
}

#[wasm_bindgen]
impl Game {
    /// the physics' shapes within `reach` m of a place (three.js), as lines: END floats an end, from that place
    pub fn shape_lines(&self, x: f64, y: f64, z: f64, reach: f32, kinds: u32, cap: u32) -> Vec<f32> {
        let at = self.ph.to_phys(x, -z, y);
        let mut out = Lines::new(at, cap as usize);
        lines(&self.ph, at, reach, kinds, &mut out);
        out.v
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::world::{groups, G_ALL};

    fn put(ph: &mut Phys, c: ColliderBuilder, at: Vector, of: u32) {
        ph.w.insert_collider(c.translation(at).collision_groups(groups(of, G_ALL)), None);
    }
    fn ends(l: &Lines) -> impl Iterator<Item = &[f32]> {
        l.v.chunks_exact(END)
    }

    #[test]
    fn each_kind_its_own_and_only_what_is_near() {
        let mut ph = Phys::new();
        put(&mut ph, ColliderBuilder::cuboid(1.0, 2.0, 3.0), Vector::new(5.0, 0.0, 0.0), G_BUILDING);
        put(&mut ph, ColliderBuilder::ball(1.0), Vector::ZERO, G_VEHICLE);
        put(&mut ph, ColliderBuilder::ball(1.0), Vector::new(500.0, 0.0, 0.0), G_VEHICLE);
        let mut l = Lines::new(Vector::ZERO, 10_000);
        lines(&ph, Vector::ZERO, 20.0, 1 << 1, &mut l);
        assert_eq!(l.v.len(), 12 * 2 * END, "a box is twelve lines");
        assert!(ends(&l).all(|e| e[3] == 1.0 && (e[0] - 5.0).abs() == 1.0 && e[1].abs() == 2.0 && e[2].abs() == 3.0));
        let mut l = Lines::new(Vector::ZERO, 10_000);
        lines(&ph, Vector::ZERO, 20.0, 1 << 3, &mut l);
        assert!(!l.v.is_empty() && ends(&l).all(|e| e[3] == 3.0 && (Vector::new(e[0], e[1], e[2]).length() - 1.0).abs() < 1e-3));
    }

    #[test]
    fn a_mesh_gives_its_triangles_near_and_the_cap_holds() {
        let mut ph = Phys::new();
        let (mut v, mut i) = (Vec::new(), Vec::new());
        for k in 0..200u32 {
            let x = k as f32 * 2.0;
            v.extend([Vector::new(x, 0.0, 0.0), Vector::new(x + 1.0, 0.0, 0.0), Vector::new(x, 0.0, 1.0)]);
            i.push([k * 3, k * 3 + 1, k * 3 + 2]);
        }
        put(&mut ph, ColliderBuilder::trimesh(v, i).unwrap(), Vector::ZERO, G_GROUND);
        let mut l = Lines::new(Vector::ZERO, 10_000);
        lines(&ph, Vector::ZERO, 10.0, u32::MAX, &mut l);
        let n = l.v.len() / (2 * END);
        assert!((15..=21).contains(&n), "{n} lines");
        let mut l = Lines::new(Vector::ZERO, 7);
        lines(&ph, Vector::ZERO, 1000.0, u32::MAX, &mut l);
        assert_eq!(l.v.len(), 7 * 2 * END);
    }
}
