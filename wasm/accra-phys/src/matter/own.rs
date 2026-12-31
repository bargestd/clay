//! Things that are drawn from a model of their own (the mall's chairs, trolleys, plates and pots: src/mall/loose.ts), so that the engine moves them and the
//! page's own model shows them: a kind is made from a model's points when it is first asked for (`model`: two boxes, or one turned round), a thing is given
//! where it stands and asleep (`give`), and each step says which of them moved, came to rest or broke (`own_ptr`: the matrix it is to be drawn with). The
//! engine draws only what they break into. With them the room they are in, as triangles (`mesh`), and somebody who walks into them (`person`).
use super::kinds::{PartDef, Shape};
use super::table::*;
use super::yard::Yard;
use super::*;
use crate::world::G_CHAR;
use std::cell::RefCell;
use wasm_bindgen::prelude::*;

/// kinds made here are numbered from this one on (past SAMPLE and every material's sample)
pub const FIRST: u16 = 400;
thread_local! { static MADE: RefCell<Vec<Vec<PartDef>>> = const { RefCell::new(Vec::new()) }; }
pub fn def(kind: u16) -> Vec<PartDef> { MADE.with_borrow(|m| m.get((kind - FIRST) as usize).cloned().unwrap_or_default()) }

/// number, what it is doing (1 moving, 0 come to rest, 2 broken: not to be drawn any more), its matrix
#[cfg(test)]
const REC: usize = 18;
/// `free`: something came at it. Until then it is held where it stands: models that touch or stand in one another by a hair would push each other about
struct Given { id: u32, size: f32, told: Pose, moving: bool, free: bool, /** the box round it as it stands held */ lo: Vector, hi: Vector }
/// what comes nearer than this in the next step sets it free (m); what stands on it goes with it
const NEAR: f32 = 0.03;
/// how far it goes before its model follows: what settles by less than this is not seen to twitch
const STIR: f32 = 0.004; const TURN: f32 = 0.006;
#[derive(Default)]
pub struct Own { given: Vec<Given>, out: Vec<f32>, meshes: Vec<(u32, ColliderHandle)>, person: Option<RigidBodyHandle>, held: Option<(usize, u32, f32)>, /** those that stand in one another (a row of trolleys): they pass through until they are apart */ nested: Vec<(u32, u32, ImpulseJointHandle)> }

/// the box round some of a model's points
fn bounds<'a>(p: impl Iterator<Item = &'a [f32]>) -> Option<([f32; 3], [f32; 3])> {
    let (mut lo, mut hi, mut any) = ([f32::MAX; 3], [f32::MIN; 3], false);
    for q in p { any = true; for a in 0..3 { lo[a] = lo[a].min(q[a]); hi[a] = hi[a].max(q[a]); } }
    any.then_some((lo, hi))
}
/// A model in boxes: one, or two one over the other (a chair's seat and its back) where that leaves a good deal less air in them. From its triangles' corners.
fn boxes(pos: &[f32]) -> Vec<([f32; 3], [f32; 3])> {
    let Some((lo, hi)) = bounds(pos.chunks_exact(3)) else { return vec![] };
    let room = |b: &([f32; 3], [f32; 3])| (0..3).map(|a| (b.1[a] - b.0[a]).max(0.004)).product::<f32>();
    let whole = room(&(lo, hi)); let mut best = (whole * 0.8, vec![(lo, hi)]);
    for k in 3..14 {
        let cut = lo[1] + (hi[1] - lo[1]) * k as f32 / 16.0;
        let (Some(mut a), Some(mut b)) = (bounds(pos.chunks_exact(3).filter(|q| q[1] <= cut)), bounds(pos.chunks_exact(3).filter(|q| q[1] > cut))) else { continue };
        a.1[1] = cut; b.0[1] = cut; let r = room(&a) + room(&b); if r < best.0 { best = (r, vec![a, b]); }
    }
    best.1
}
fn of(m: &[f32]) -> (Pose, f32) {
    let c = |k: usize| Vector::new(m[k * 4], m[k * 4 + 1], m[k * 4 + 2]); let size = c(0).length().max(1e-4);
    let r = Rotation::from_mat3(&Matrix::from_cols(c(0) / size, c(1) / size, c(2) / size));
    (Pose::from_parts(c(3), r.normalize()), size)
}
fn matrix(p: &Pose, s: f32) -> [f32; 16] {
    let c = [Vector::X, Vector::Y, Vector::Z].map(|a| p.rotation * a * s); let t = p.translation;
    [c[0].x, c[0].y, c[0].z, 0.0, c[1].x, c[1].y, c[1].z, 0.0, c[2].x, c[2].y, c[2].z, 0.0, t.x, t.y, t.z, 1.0]
}

#[wasm_bindgen]
impl Yard {
    /// A kind made from a model `size` times as large as its points: `mat` the material's row, `sort` 0 boxes, 1 turned round, 2 a ball; `tough`: never breaks; `kg` its
    /// weight, `hue` its pieces' colour (0: the material's). Its number
    #[allow(clippy::too_many_arguments)]
    pub fn model(&mut self, mat: usize, sort: u32, tough: bool, kg: f32, hue: u32, size: f32, pos: &[f32]) -> u16 {
        let id = MATS[mat.min(MATS.len() - 1)].id; let b = boxes(pos); let all: f32 = b.iter().map(|b| (0..3).map(|a| (b.1[a] - b.0[a]).max(0.01)).product::<f32>()).sum();
        let part = |shape: Shape, at: [f32; 3], kg: f32| {
            // (made once a kind and kept for good, as the written ones are)
            let set = |t: f32| -> &'static [(usize, f32)] { Box::leak(vec![(f::KG, kg), (f::TOUGH, t)].into_boxed_slice()) };
            let d = PartDef { name: "model", mat: id, shape, at: at.map(|v| v * size), turn: [0.0; 3], on: 0, set: set(1.0), hue };
            // (what breaks at all breaks when it is let fall from the hand: 3 J a kilogram, whatever the table has for a wall as thick)
            let t = if tough { 1e9 } else { (3.0 * kg / Matter::limits(&self.m.make_part(1, 0, &d, Some(&[f32::NAN; f::N]))).1.max(0.01)).min(1.0) };
            PartDef { name: "model", mat: id, shape, at: at.map(|v| v * size), turn: [0.0; 3], on: 0, set: set(t), hue }
        };
        let parts: Vec<PartDef> = if sort > 0 {
            let Some((lo, hi)) = bounds(pos.chunks_exact(3)) else { return 0 }; let (c, h) = ([(lo[0] + hi[0]) * 0.5, (lo[1] + hi[1]) * 0.5, (lo[2] + hi[2]) * 0.5], (hi[1] - lo[1]).max(0.006));
            // (as wide below and above as its points are there: a vase's belly, a plate's rim)
            let wide = |a: f32, b: f32| pos.chunks_exact(3).filter(|q| (a..=b).contains(&((q[1] - lo[1]) / h))).map(|q| (q[0] - c[0]).hypot(q[2] - c[2])).fold(0.0f32, f32::max);
            let (foot, rim) = (wide(-0.01, 0.45), wide(0.55, 1.01)); let r = foot.max(rim).max(0.004);
            if sort == 2 { vec![part(Shape::Ball(h * 0.5 * size), c, kg)] } else { vec![part(Shape::Round((if foot > 0.0 { foot } else { r }) * size, (if rim > 0.0 { rim } else { r }) * size, h * 0.5 * size), c, kg)] }
        } else {
            b.iter().map(|b| { let d: [f32; 3] = std::array::from_fn(|a| (b.1[a] - b.0[a]).max(0.01)); part(Shape::Cuboid(d[0] * 0.5 * size, d[1] * 0.5 * size, d[2] * 0.5 * size), std::array::from_fn(|a| (b.0[a] + b.1[a]) * 0.5), kg * d[0] * d[1] * d[2] / all) }).collect()
        };
        if parts.is_empty() { return 0; }
        let n = MADE.with_borrow_mut(|m| { m.push(parts); m.len() - 1 }) as u16 + FIRST;
        // (nothing is changed on them in the book, but there is a row for each)
        let book = &mut self.m.book.kinds; if book.len() <= n as usize { book.resize(n as usize + 1, vec![]); }
        n
    }
    /// a thing of a kind made here, where its model stands (`m`: the matrix it is drawn with), asleep until something meets it
    /// (`hue`: its own paint, 0 as its kind has it)
    pub fn give(&mut self, id: u32, kind: u16, hue: u32, m: &[f32]) {
        self.take(id); let (at, size) = of(m);
        self.m.place(&mut self.ph, id, Placed { kind, at, own: vec![], touched: false });
        let Some(s) = self.m.slot_of(id) else { return };
        let Some(t) = self.m.things[s].as_mut() else { return }; let h = t.body; if hue != 0 { for p in &mut t.parts { p.hue = hue; } }
        if let Some(b) = self.ph.w.bodies.get_mut(h) { b.set_body_type(RigidBodyType::Fixed, false); }
        let (lo, hi) = self.box_of(h); self.own.given.push(Given { id, size, told: at, moving: false, free: false, lo, hi });
    }
    /// no longer the engine's: it stays as it lies
    pub fn take(&mut self, id: u32) { if let Some(k) = self.own.given.iter().position(|g| g.id == id) { self.own.given.swap_remove(k); self.m.unplace(&mut self.ph, id); } }
    pub fn give_all(&mut self, ids: &[u32], kinds: &[u16], hues: &[u32], m: &[f32]) { for (k, id) in ids.iter().enumerate() { self.give(*id, kinds[k], hues[k], &m[k * 16..k * 16 + 16]); } }
    pub fn take_all(&mut self, ids: &[u32]) { for id in ids { self.take(*id); } }
    /// the box round a body's parts, as it stands
    fn box_of(&self, h: RigidBodyHandle) -> (Vector, Vector) {
        let (mut lo, mut hi) = (Vector::splat(f32::MAX), Vector::splat(f32::MIN)); let w = &self.ph.w; let Some(b) = w.bodies.get(h) else { return (lo, hi) };
        for c in b.colliders() { let c = &w.colliders[*c]; let p = *b.position() * c.position_wrt_parent().copied().unwrap_or(Pose::IDENTITY); let a = c.shape().compute_aabb(&p); lo = lo.min(a.mins); hi = hi.max(a.maxs); }
        (lo, hi)
    }
    fn body_of(&self, id: u32) -> Option<RigidBodyHandle> { self.m.slot_of(id).and_then(|s| self.m.things[s].as_ref()).map(|t| t.body) }
    /// one set free, and what stands on it, and on that
    fn free(&mut self, k: usize) {
        let mut list = vec![k];
        while let Some(k) = list.pop() {
            if self.own.given[k].free { continue; } self.own.given[k].free = true; let (id, lo, hi) = { let g = &self.own.given[k]; (g.id, g.lo, g.hi) };
            if let Some(b) = self.body_of(id).and_then(|h| self.ph.w.bodies.get_mut(h)) { b.set_body_type(RigidBodyType::Dynamic, true); }
            self.above(lo, hi, &mut list); self.nest(id, lo, hi);
        }
    }
    /// how deep two bodies stand in one another (m; under nothing: how far apart they are, FAR at the most)
    fn deep(&self, a: RigidBodyHandle, b: RigidBodyHandle) -> f32 {
        let w = &self.ph.w; let (Some(p), Some(q)) = (w.bodies.get(a), w.bodies.get(b)) else { return -1.0 }; let mut most = -1.0f32;
        for i in p.colliders() { for j in q.colliders() {
            let (c, d) = (&w.colliders[*i], &w.colliders[*j]); let at = |r: &RigidBody, c: &Collider| *r.position() * c.position_wrt_parent().copied().unwrap_or(Pose::IDENTITY);
            if let Ok(Some(t)) = rapier3d::parry::query::contact(&at(p, c), c.shape(), &at(q, d), d.shape(), 0.004) { most = most.max(-t.dist); }
        } }
        most
    }
    /// one set free that stands in others: with each of those it does not meet (a joint that holds nothing, only for its contacts being off)
    fn nest(&mut self, id: u32, lo: Vector, hi: Vector) {
        let Some(a) = self.body_of(id) else { return };
        let by: Vec<u32> = self.own.given.iter().filter(|g| g.id != id && g.lo.cmple(hi).all() && g.hi.cmpge(lo).all() && !self.own.nested.iter().any(|n| (n.0 == id && n.1 == g.id) || (n.1 == id && n.0 == g.id))).map(|g| g.id).collect();
        for o in by { let Some(b) = self.body_of(o) else { continue }; if self.deep(a, b) < 0.012 { continue; }
            let j = self.ph.w.insert_impulse_joint(a, b, GenericJointBuilder::new(JointAxesMask::empty()).contacts_enabled(false)); self.own.nested.push((id, o, j)); }
    }
    /// those that have come apart meet again
    fn apart(&mut self) {
        let list = std::mem::take(&mut self.own.nested);
        for n in list {
            let there = self.own.given.iter().filter(|g| g.id == n.0 || g.id == n.1).count() == 2; let (a, b) = (self.body_of(n.0), self.body_of(n.1));
            if there && matches!((a, b), (Some(a), Some(b)) if self.deep(a, b) > 0.002) { self.own.nested.push(n); } else { self.ph.w.remove_impulse_joint(n.2); }
        }
    }
    /// what is held and stands on a box
    fn above(&self, lo: Vector, hi: Vector, list: &mut Vec<usize>) {
        let mid = (lo.y + hi.y) * 0.5;
        for (n, g) in self.own.given.iter().enumerate() { if !g.free && g.lo.y > mid && g.lo.y < hi.y + NEAR && g.lo.x < hi.x && g.hi.x > lo.x && g.lo.z < hi.z && g.hi.z > lo.z { list.push(n); } }
    }
    /// before a step: whoever or whatever comes at a thing that is held sets it free
    pub(crate) fn stir(&mut self, dt: f32) {
        if !self.own.nested.is_empty() { self.apart(); }
        if self.own.given.iter().all(|g| g.free) { return; }
        let mut come: Vec<(Vector, Vector)> = Vec::new(); let person = self.own.person;
        for (h, b) in self.ph.w.bodies.iter() {
            if !b.is_dynamic() || (Some(h) != person && (b.is_sleeping() || b.linvel().length() + b.angvel().length() * 0.2 < 0.25)) { continue; }
            let (lo, hi) = self.box_of(h); let go = b.linvel() * dt * 2.0; let n = Vector::splat(if Some(h) == person { 0.0 } else { NEAR }); come.push((lo.min(lo + go) - n, hi.max(hi + go) + n));
        }
        for k in 0..self.own.given.len() { let g = &self.own.given[k]; if !g.free && come.iter().any(|(lo, hi)| g.lo.cmple(*hi).all() && g.hi.cmpge(*lo).all()) { self.free(k); } }
    }
    /// after a step: what is to be said of the things given (REC numbers each)
    pub(crate) fn tell(&mut self) {
        let Own { given, out, .. } = &mut self.own; out.clear(); let (m, ph) = (&self.m, &self.ph);
        let (mut done, mut gone) = (Vec::new(), Vec::new());
        given.retain_mut(|g| {
            let b = m.slot_of(g.id).and_then(|s| m.things[s].as_ref()).and_then(|t| ph.w.bodies.get(t.body));
            let Some(b) = b else { gone.push((g.lo, g.hi)); out.extend([g.id as f32, 2.0]); out.extend([0.0; 16]); return false };
            let p = *b.position(); let far = (p.translation - g.told.translation).length() > STIR || p.rotation.dot(g.told.rotation).abs() < 1.0 - TURN * TURN * 0.125;
            if !g.free { return true; }
            let still = b.is_sleeping(); if still { done.push(g.id); }
            // (leaned against, it is awake and goes nowhere: nothing to write)
            if g.moving && !still && (p.translation - g.told.translation).length() < 0.0004 && p.rotation.dot(g.told.rotation).abs() > 1.0 - 1e-7 { return true; }
            if (g.moving && !still) || (far && !g.moving) { g.moving = !still; g.told = p; } else if g.moving { g.moving = false; g.told = p; } else { return true }
            out.extend([g.id as f32, g.moving as u32 as f32]); out.extend(matrix(&p, g.size)); true
        });
        // (what came to rest is held there; what stood on a thing that broke falls)
        for id in done { let Some(h) = self.body_of(id) else { continue }; let (lo, hi) = self.box_of(h); if let Some(b) = self.ph.w.bodies.get_mut(h) { b.set_body_type(RigidBodyType::Fixed, false); } if let Some(g) = self.own.given.iter_mut().find(|g| g.id == id) { (g.free, g.lo, g.hi) = (false, lo, hi); } }
        for (lo, hi) in gone { let mut l = vec![]; self.above(lo, hi, &mut l); for k in l { self.free(k); } }
    }
    pub fn own_ptr(&self) -> *const f32 { self.own.out.as_ptr() }
    pub fn own_len(&self) -> usize { self.own.out.len() }

    /// Triangles that stay (a room, a table's model at each of `places`: a matrix each, or none for as they are), called back by `group` (`unmesh`)
    pub fn mesh(&mut self, group: u32, mat: usize, pos: &[f32], idx: &[u32], places: &[f32]) {
        let one = [1.0f32, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0]; let places = if places.is_empty() { &one[..] } else { places };
        let mut made: Vec<(f32, SharedShape)> = Vec::new();
        for m in places.chunks_exact(16) {
            let (at, size) = of(m);
            // (one shape for all that are as large)
            let s = match made.iter().find(|s| (s.0 - size).abs() < 1e-4) { Some(s) => s.1.clone(), None => {
                let p: Vec<Vector> = pos.chunks_exact(3).map(|q| Vector::new(q[0], q[1], q[2]) * size).collect(); let t: Vec<[u32; 3]> = idx.chunks_exact(3).map(|t| [t[0], t[1], t[2]]).collect();
                if t.is_empty() { return; }
                let Ok(s) = SharedShape::trimesh(p, t) else { return }; made.push((size, s.clone())); s
            } };
            let c = ColliderBuilder::new(s).position(at).friction(0.6).collision_groups(groups(G_GROUND, G_ALL)).user_data(mat_bits(mat));
            let h = self.ph.w.insert_collider(c, None); self.own.meshes.push((group, h));
        }
    }
    /// boxes that stay: middle, half its size, then how it is turned about the upright; seven numbers each
    pub fn blocks(&mut self, group: u32, mat: usize, b: &[f32]) {
        for b in b.chunks_exact(7) {
            let c = ColliderBuilder::cuboid(b[3], b[4], b[5]).position(Pose::from_parts(Vector::new(b[0], b[1], b[2]), Rotation::from_rotation_y(b[6]))).friction(0.6).collision_groups(groups(G_GROUND, G_ALL)).user_data(mat_bits(mat));
            let h = self.ph.w.insert_collider(c, None); self.own.meshes.push((group, h));
        }
    }
    pub fn unmesh(&mut self, group: u32) { let w = &mut self.ph.w; self.own.meshes.retain(|(g, h)| { if *g == group { w.remove_collider(*h); } *g != group }); }

    /// Somebody walking, their feet there: 75 kg that shoves what is loose and is stopped by nothing (what they walk on and into is the page's own)
    pub fn person(&mut self, x: f32, y: f32, z: f32) {
        let to = Vector::new(x, y + 0.88, z);
        let h = match self.own.person { Some(h) => h, None => {
            let h = self.ph.w.insert_body(RigidBodyBuilder::dynamic().translation(to).lock_rotations().gravity_scale(0.0).can_sleep(false).ccd_enabled(false));
            self.ph.w.insert_collider(ColliderBuilder::capsule_y(0.58, 0.26).mass(75.0).friction(0.2).collision_groups(groups(G_CHAR, G_DEBRIS)).user_data(mat_bits(by_id("flesh"))), Some(h));
            self.own.person = Some(h); h
        } };
        let Some(b) = self.ph.w.bodies.get_mut(h) else { return };
        let off = to - b.translation();
        if off.length() > 1.2 { b.set_translation(to, true); b.set_linvel(Vector::ZERO, true); return; }
        // (after their place as fast as they go; never harder than one can shove)
        let want = off * 24.0; let v = b.linvel(); let mut dv = Vector::new(want.x - v.x, 0.0, want.z - v.z); let most = 900.0 / 75.0 / 60.0; let l = dv.length(); if l > most * 4.0 { dv *= most * 4.0 / l; }
        b.set_translation(Vector::new(b.translation().x, to.y, b.translation().z), true); b.set_linvel(Vector::new(v.x + dv.x, 0.0, v.z + dv.z), true);
    }
    /// The loose thing a look meets within `far` m, taken hold of there (`force` N at most): the kind it is, -1 when it was broken off something, -2 nothing
    #[allow(clippy::too_many_arguments)]
    pub fn hold(&mut self, x: f32, y: f32, z: f32, dx: f32, dy: f32, dz: f32, far: f32, force: f32) -> i32 {
        let (o, d) = (Vector::new(x, y, z), Vector::new(dx, dy, dz)); let w = &self.ph.w; let mut f = QueryFilter::default(); if let Some(p) = self.own.person { f = f.exclude_rigid_body(p); }
        let hit = { let q = w.broad_phase.as_query_pipeline(w.narrow_phase.query_dispatcher(), &w.bodies, &w.colliders, f);
            // (small things are hard to look at: a thin ray, then a ball along it)
            q.cast_ray(&Ray::new(o, d), far, true).or_else(|| q.cast_shape(&Pose::from_translation(o), d, &Ball::new(0.07), rapier3d::parry::query::ShapeCastOptions { max_time_of_impact: far, target_distance: 0.0, stop_at_penetration: false, compute_impact_geometry_on_penetration: false }).map(|(h, t)| (h, t.time_of_impact))) };
        let Some((h, t)) = hit else { return -2 }; let u = w.colliders[h].user_data; if u & MINE == 0 { return -2; }
        let s = u as u32 as usize / PARTS; if let Some(id) = self.m.things.get(s).and_then(|t| t.as_ref()).map(|t| t.root) { if let Some(k) = self.own.given.iter().position(|g| g.id == id) { self.free(k); } }
        if !self.m.grab(&mut self.ph, s, o + d * t, force) { return -2; }
        let Some(k) = self.m.things[s].as_ref() else { return -2 }; self.own.held = Some((s, k.serial, t.clamp(0.75, 1.3))); if k.age == 0 { k.kind as i32 } else { -1 }
    }
    /// what is held carried in front of a look; false once it is gone
    pub fn carry(&mut self, x: f32, y: f32, z: f32, dx: f32, dy: f32, dz: f32) -> bool {
        let Some((s, serial, t)) = self.own.held else { return false };
        let Some(b) = self.m.things[s].as_ref().filter(|t| t.serial == serial).map(|t| t.body) else { self.own.held = None; return false };
        self.m.drag(Vector::new(x + dx * t, y + dy * t, z + dz * t)); if let Some(b) = self.ph.w.bodies.get_mut(b) { b.wake_up(true); let v = b.angvel() * 0.9; b.set_angvel(v, true); } true
    }
    /// let go, or thrown along a look at `speed` m/s (what is heavy goes slower)
    pub fn cast(&mut self, dx: f32, dy: f32, dz: f32, speed: f32) {
        self.m.drop_it(&mut self.ph); let Some((s, serial, _)) = self.own.held.take() else { return };
        let Some(b) = self.m.things[s].as_ref().filter(|t| t.serial == serial).and_then(|t| self.ph.w.bodies.get_mut(t.body)) else { return }; if speed <= 0.0 { return; }
        let v = speed * (3.0 / b.mass().max(0.05)).powf(0.4).clamp(0.2, 1.4); b.set_linvel(Vector::new(dx * v, dy * v + 0.8, dz * v), true); b.set_angvel(Vector::new(dz, 0.3, -dx) * v * 0.6, true);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn chair() -> Vec<f32> { let mut v = vec![]; for (lo, hi) in [([-0.21f32, 0.0, -0.21], [0.21f32, 0.45, 0.21]), ([-0.21, 0.45, 0.19], [0.21, 0.85, 0.22])] { for i in 0..8 { v.extend((0..3).map(|a| if i >> a & 1 == 1 { hi[a] } else { lo[a] })); } } v }
    fn at(x: f32, y: f32, z: f32) -> [f32; 16] { matrix(&Pose::from_translation(Vector::new(x, y, z)), 1.0) }
    fn yard() -> Yard { let mut y = Yard::new(64, 8, 8, 2, 0); y.mesh(1, by_id("ceramic"), &[-9.0, 0.0, -9.0, -9.0, 0.0, 9.0, 9.0, 0.0, 9.0, 9.0, 0.0, -9.0], &[0, 1, 2, 0, 2, 3], &[]); y }
    #[test]
    fn a_chair_is_a_seat_and_a_back() { let b = boxes(&chair()); assert_eq!(b.len(), 2); assert!(b[1].1[2] - b[1].0[2] < 0.05, "{b:?}"); }
    #[test]
    fn it_sleeps_until_somebody_walks_into_it() {
        let mut y = yard(); let k = y.model(by_id("wood"), 0, true, 5.0, 0, 1.0, &chair()); y.give(7, k, 0, &at(0.0, 0.0, 0.0)); y.person(-2.0, 0.0, 0.0);
        for _ in 0..60 { y.step(1.0 / 60.0); assert_eq!(y.own_len(), 0, "nothing moved it"); }
        for i in 0..90 { y.person(-2.0 + i as f32 * 1.9 / 60.0, 0.0, 0.0); y.step(1.0 / 60.0); }
        let mut rest = None; for _ in 0..360 { y.person(0.8, 0.0, 0.0); y.step(1.0 / 60.0); if y.own_len() >= REC && y.own.out[1] == 0.0 { rest = Some(y.own.out[14]); } }
        let p = y.own.given[0].told.translation; assert!(p.x > 0.3 && p.x < 4.0 && p.y.abs() < 0.3, "{p:?}"); assert!(rest.is_some(), "it comes to rest and says so");
    }
    #[test]
    fn crowded_chairs_stand_still_until_one_is_met_and_what_stands_on_it_falls() {
        let mut y = yard(); let k = y.model(by_id("wood"), 0, true, 5.0, 0, 1.0, &chair()); let c = y.model(by_id("clay"), 0, true, 0.4, 0, 0.2, &chair());
        // (each stands 1 cm into the next; a cup on the last one's back)
        for i in 0..6 { y.give(i, k, 0, &at(i as f32 * 0.41, 0.0, 0.0)); } y.give(9, c, 0, &at(2.05, 0.85, 0.2));
        for _ in 0..120 { y.step(1.0 / 60.0); assert_eq!(y.own_len(), 0, "none pushes another"); }
        for i in 0..150 { y.person(2.05, 0.0, 1.6 - (i as f32 * 0.02).min(1.2)); y.step(1.0 / 60.0); }
        for _ in 0..300 { y.person(2.05, 0.0, 1.6); y.step(1.0 / 60.0); }
        let g = |id: u32| y.own.given.iter().find(|g| g.id == id).unwrap(); assert!(g(5).told.translation.z < -0.1, "shoved"); assert!(g(9).told.translation.y < 0.6, "fell: {:?}", g(9).told.translation); assert_eq!(g(0).told.translation, Vector::ZERO, "the far end never knew");
        assert!(y.own.given.iter().all(|g| !g.free), "all at rest again");
    }
    #[test]
    fn a_vase_and_a_plate_let_fall_from_the_hand_break() {
        for (foot, rim, h, kg, from) in [(0.1f32, 0.05, 0.34f32, 1.1, 1.0), (0.08, 0.13, 0.025, 0.6, 1.0), (0.05, 0.08, 0.07, 0.5, 1.0)] {
            let mut y = yard(); let pts: Vec<f32> = (0..64).flat_map(|i| { let a = i as f32 * 0.4; let (r, z) = if i % 2 == 0 { (foot, 0.0) } else { (rim, h) }; [a.cos() * r, z, a.sin() * r] }).collect();
            let k = y.model(by_id("clay"), 1, false, kg, 0, 1.0, &pts); y.give(1, k, 0, &at(0.0, from, 0.0)); y.free(0); let mut broke = false; for _ in 0..120 { y.step(1.0 / 60.0); broke |= y.own.out.chunks(REC).any(|r| r[1] == 2.0); } assert!(broke, "{h} m high");
        }
    }
    #[test]
    fn one_out_of_a_nested_row_leaves_the_rest() {
        let mut y = yard(); let k = y.model(by_id("steel"), 0, true, 19.0, 0, 1.0, &chair()); for i in 0..6 { y.give(i, k, 0, &at(0.0, 0.0, i as f32 * 0.2)); }
        y.step(1.0 / 60.0); assert!(y.hold(0.0, 0.3, -1.6, 0.0, 0.0, 1.0, 3.0, 420.0) >= FIRST as i32);
        for i in 0..150 { y.carry(0.0, 1.6, -1.2 - i as f32 * 0.01, 0.0, -0.2, 0.98); y.step(1.0 / 60.0); } y.cast(0.0, 0.0, -1.0, 0.0); for _ in 0..200 { y.step(1.0 / 60.0); }
        let z = |id: u32| y.own.given.iter().find(|g| g.id == id).unwrap().told.translation; assert!(z(0).z < -0.5, "{:?}", z(0));
        for i in 1..6 { let p = z(i); assert!((p.z - i as f32 * 0.2).abs() < 0.03 && p.x.abs() < 0.03 && p.y.abs() < 0.03, "{i}: {p:?}"); } assert!(y.own.nested.iter().all(|n| n.0 != 0 && n.1 != 0), "it meets them again");
    }
    #[test]
    fn a_plate_thrown_breaks_and_a_chair_does_not() {
        let mut y = yard(); let ring: Vec<f32> = (0..48).flat_map(|i| { let a = i as f32 * 0.4; let r = if i % 2 == 0 { 0.08 } else { 0.13 }; [a.cos() * r, if i % 2 == 0 { 0.0 } else { 0.025 }, a.sin() * r] }).collect();
        let (p, c) = (y.model(by_id("clay"), 1, false, 0.5, 0xffffff, 1.0, &ring), y.model(by_id("wood"), 0, true, 5.0, 0, 1.0, &chair()));
        for (id, k) in [(1, p), (2, c)] {
            y.give(id, k, 0, &at(0.0, 1.0, 0.0)); y.step(1.0 / 60.0); assert!(y.hold(0.0, 1.4, 1.0, 0.0, -0.37, -0.93, 2.0, 200.0) >= FIRST as i32); assert!(y.carry(0.0, 1.5, 1.0, 0.0, 0.0, -1.0));
            for _ in 0..30 { y.carry(0.0, 1.5, 1.0, 0.0, 0.0, -1.0); y.step(1.0 / 60.0); } y.cast(0.0, -0.4, -0.9, 9.0);
            let mut broke = false; for _ in 0..180 { y.step(1.0 / 60.0); broke |= y.own.out.chunks(REC).any(|r| r[1] == 2.0); } assert_eq!(broke, id == 1, "{id}"); y.take(id);
        }
    }
}
