//! What things are made of and what that does: every part of a thing has a material, and from it its weight, its grip and
//! bounce, the blow it gives at and the blow it breaks at, how it goes, and what is heard (docs/research/physics-properties,
//! the fourteen decisions; Kobina's go-ahead of 27 Dec 2026: "build the playground on all my recommendations").
//!
//!   table.rs    the materials, the pairs whose grip is special, the sound sets
//!   kinds.rs    the playground's things, as parts
//!   shatter.rs  a part cut into its pieces
//!   shell.rs    parts welded into one: how it caves in, and the hollow it is left with
//!   mesh.rs     a thing's parts as triangles, with its dents and cracks
//!   yard.rs     the playground's door (wasm): one Matter, one world, some ground, a tank of water
//!
//! A blow is worth half the two weights' reduced mass times the square of the speed they meet at, and the two sides share
//! it, the softer taking more. A part takes what its volume times its material's two energies come to: past the first it
//! dents or cracks, past the second it breaks, and past what holds it, it comes away. The blow is read in Rapier's contact
//! hook, before the contact is solved, so what breaks never stops what broke it as a wall would: it takes from it the
//! energy the breaking cost and no more.
//!
//! Cost: nothing but Rapier's own for a thing that touches nothing; for a pair in touch, a table read and a few dozen
//! operations a step; a break cuts its pieces once. All of it bounded by the preset's caps (Caps).
pub mod coach;
pub mod kinds;
pub mod mesh;
pub mod own;
pub mod shatter;
pub mod shell;
pub mod table;
pub mod yard;
#[cfg(test)]
mod tests;

use crate::world::{groups, Phys, DT, G_ALL, G_DEBRIS, G_GROUND};
use kinds::{PartDef, Shape, KINDS, RAMS};
use rapier3d::prelude::*;
use shatter::{Cut, Dice, Solid};
use shell::{Crush, Peg, Shell, BUMPER, LEANT};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use table::*;

/// things and pieces at once, parts to a thing
pub const SLOTS: usize = 640;
pub const PARTS: usize = 64;
/// kinds from here on are a plain sample of a material (kind - SAMPLE), and from RAM a weight to strike with
pub const RAM: u16 = 200;
pub const SAMPLE: u16 = 300;
const NONE: u32 = u32::MAX;

/// a collider's user data: the low word its part (slot * PARTS + part) where MINE is set; its material in the byte from
/// MAT_AT, which any collider of the world may carry (free in the game's own: lib.rs TAG, WALLS_TAG are above it)
const MINE: u128 = 1 << 125;
pub const MAT_AT: u32 = 112;
pub fn mat_bits(m: usize) -> u128 { (m as u128) << MAT_AT }

/// the slowest meeting that is a blow at all, and the least that is heard (m/s, J)
const V_BLOW: f32 = 0.35;
const E_HEARD: f32 = 0.02;
/// so many times the J that lay a heavy post flat, in half the blow, and it snaps
const SNAPS: f32 = 4.0;
/// a wall or a sheet gives and breaks where it is struck, not all along it: half of what counts (m)
const LOCAL: f32 = 1.25;
/// pieces smaller than this are only dust (m3)
const CRUMB: f32 = 4.0e-6;

/// what each preset allows (src/core/quality.ts matter)
#[derive(Clone, Copy)]
pub struct Caps { pub loose: usize, pub pieces: usize, pub voices: usize, pub scrapes: usize, pub soft: usize }

/// a part as the contact hook needs it: all of it worked out beforehand
#[derive(Clone, Copy)]
struct Hot {
    mat: u8, dry: f32, wet: f32, bounce: f32, hard: f32, gives: f32, breaks: f32, hold: f32, kg: f32,
    /// what makes a hole in it where something small and hard strikes, however large it is
    spot: f32,
    ground: bool, slick: bool,
    /// welded into a shell, or nailed into a frame that leans; a vehicle's body; big enough to go into a hollow, not through a sheet
    weld: bool, nail: bool, car: bool, big: bool,
    /// a vehicle's wheel; what a wheel rolls flat; a leg, which holds no vehicle up
    wheel: bool, flat: bool, limb: bool,
    /// swinging on a hinge or on its bent foot: pushed round it, not crushed into; and a post too heavy to be pushed over by a
    /// touch: a vehicle folds round it first
    turns: bool, post: bool,
}
const BLANK: Hot = Hot { mat: 0, dry: 0.6, wet: 0.5, bounce: 0.2, hard: 0.6, gives: f32::INFINITY, breaks: f32::INFINITY, hold: f32::INFINITY, kg: 1e6, spot: f32::INFINITY, ground: true, slick: false, weld: false, nail: false, car: false, big: false, wheel: false, flat: false, limb: false, turns: false, post: false };

#[derive(Clone, Copy, PartialEq, Debug)]
enum Fate { Stands, Gives, Loosed, Broke }
#[derive(Clone, Copy)]
struct Blow { key: [u32; 2], mat: [u8; 2], body: [Option<RigidBodyHandle>; 2], share: [f32; 2], /** what each is marked by and broken by, as it was when struck */ lim: [[f32; 2]; 2], fate: [Fate; 2], e: f32, mu: f32, v: f32, p: Vector, n: Vector, /** the two go into one another (shell.rs) */ crush: bool }
#[derive(Clone, Copy)]
struct Slide { key: u32, other: u8, speed: f32, p: Vector }
#[derive(Clone, Copy)]
pub struct Puddle { pub x: f32, pub z: f32, pub r: f32, pub full: f32, pub mat: u8, /** litres so far */ pub l: f32 }

struct Hook {
    hot: Vec<Hot>,
    mats: Vec<Hot>,
    /// a pair's row in PAIRS + 1, 0: the mean of the two
    pair: Vec<u8>,
    wet: f32,
    puddles: Vec<Puddle>,
    blows: Mutex<Vec<Blow>>,
    slides: Mutex<Vec<Slide>>,
    /// a bit a thing: a vehicle up against something that can hold it, this step
    firm: [AtomicU64; SLOTS / 64],
    /// where each leaning post is bent: its foot is in the ground, and does not land on it
    feet: Vec<(u32, Vector)>,
    /// by slot, the shells that are bent; and who is on the way into which now
    shells: Vec<Option<Box<(Shell, Vec<Mark>)>>>,
    crushing: Vec<Caving>,
}
/// something on its way into a thing: whose, by what, and where on the thing and which way in (its own axes); `room`: what is
/// further in than that and faces it is met for itself (a container's far wall, by what came in at its front)
struct Caving { slot: u32, by: Option<RigidBodyHandle>, lead: Vector, dir: Vector, room: bool }
/// what is no lower than this under the top of the ground beside it is on it, not against its side (m)
const SEAM: f32 = 0.08;
/// so much further in, and it is another wall
pub(self) const FURTHER: f32 = 0.45;
/// how far along `dir` a box begins
pub(self) fn nearest(at: &Pose, half: Vector, dir: Vector) -> f32 { at.translation.dot(dir) - (at.rotation.inverse() * dir).abs().dot(half) }
impl Hook {
    #[inline]
    fn side(&self, u: u128) -> (&Hot, u32) {
        if u & MINE != 0 { let k = u as u32; (&self.hot[k as usize], k) } else { (&self.mats[((u >> MAT_AT) & 0xff) as usize % MATS.len()], NONE) }
    }
    fn grip(&self, a: &Hot, b: &Hot, p: Vector) -> f32 {
        let mut wet = self.wet;
        let mut oil = 1.0;
        if a.ground || b.ground {
            for q in &self.puddles {
                if (p.x - q.x).powi(2) + (p.z - q.z).powi(2) < q.r * q.r { wet = 1.0; if MATS[q.mat as usize].id == "palm_oil" { oil = 0.3; } }
            }
        }
        let k = self.pair[a.mat as usize * MATS.len() + b.mat as usize];
        let (dry, w) = if k > 0 { (PAIRS[k as usize - 1].2, PAIRS[k as usize - 1].3) } else { ((a.dry * b.dry).sqrt(), (a.wet * b.wet).sqrt()) };
        let g = (dry + (w - dry) * wet) * oil;
        if (a.slick && b.ground) || (b.slick && a.ground) { g * 0.03 } else { g }
    }
}
impl PhysicsHooks for Hook {
    fn modify_solver_contacts(&self, cx: &mut ContactModificationContext) {
        let (Some(ca), Some(cb)) = (cx.colliders.get(cx.collider1), cx.colliders.get(cx.collider2)) else { return };
        let ((a, ka), (b, kb)) = (self.side(ca.user_data), self.side(cb.user_data));
        let (ha, hb) = (cx.rigid_body1, cx.rigid_body2);
        let (ba, bb) = (ha.and_then(|h| cx.bodies.get(h)), hb.and_then(|h| cx.bodies.get(h)));
        let bodies = cx.bodies;
        let Some(m) = cx.rigid_mut() else { return };
        if m.solver_contacts.is_empty() { return; }
        // (a cloth is tied to its own poles: the two do not rub)
        if ka != NONE && kb != NONE && ka as usize / PARTS == kb as usize / PARTS { m.solver_contacts.clear(); return; }
        // (slabs of ground laid side by side are one floor: nothing trips on the hidden side of the next one)
        for (h, c, out) in [(a, ca, -1.0f32), (b, cb, 1.0)] {
            if !h.ground || m.normal.y.abs() > 0.9995 { continue; }
            let Some(s) = c.shape().as_cuboid() else { continue };
            let p = c.position();
            if (p.rotation * Vector::Y).y < 0.999 { continue; }
            let top = p.translation.y + s.half_extents.y;
            // (its own highest point there, and the lowest of what lies against it)
            let low = m.solver_contacts.iter().fold(f32::INFINITY, |l, c| l.min(c.anchor1.y));
            if low < top - SEAM { continue; }
            *m.normal = Vector::Y * -out;
            for c in m.solver_contacts.iter_mut() { c.dist = (c.anchor1.y - top).min(0.0); }
        }
        // (a welded sheet is met on its face: what lies against it, deep in it, is put back on its own side of it and not
        // slid out over its edge)
        for (k, h, c, o, oc, ob, out) in [(ka, a, ca, b, cb, bb, 1.0f32), (kb, b, cb, a, ca, ba, -1.0)] {
            if k == NONE || !h.weld || h.car || !o.big { continue; }
            let (Some(s), Some(r)) = (c.shape().as_cuboid(), ob) else { continue };
            let e = s.half_extents;
            if e.min_element() > 0.03 || e.y < 0.3 { continue; }
            let q = c.position().inverse_transform_point(r.center_of_mass());
            let thin = if e.x < e.z { Vector::X } else { Vector::Z };
            if q.y.abs() > e.y + 0.1 || (q.x * thin.z).abs() + (q.z * thin.x).abs() > e.x.max(e.z) { continue; }
            let f = c.position().rotation * thin * (q.dot(thin).signum() * out);
            if m.normal.dot(f) > 0.5 { continue; }
            *m.normal = f;
            // (as deep as it is in it: a hollow is taken off that, further on)
            let dist = oc.shape().as_cuboid().map_or(-0.05, |s| nearest(oc.position(), s.half_extents, f * out) - c.position().translation.dot(f * out) - e.min_element());
            for c in m.solver_contacts.iter_mut() { c.dist = dist.min(-0.05); }
        }
        // (a roof or a rail a vehicle's front is deep in is met head on, the way it is going: not from under or over it, which would
        // prise the whole box up)
        for (h, c, o, oc, out) in [(a, ca, b, cb, 1.0f32), (b, cb, a, ca, -1.0)] {
            if !h.weld || h.car || !o.car || o.kg < 400.0 || m.normal.y.abs() < 0.45 || !m.solver_contacts.iter().any(|c| c.dist < -0.06) { continue; }
            let (Some(s), Some(q)) = (c.shape().as_cuboid(), oc.shape().as_cuboid()) else { continue };
            let x = oc.position().rotation * Vector::X;
            let x = Vector::new(x.x, 0.0, x.z).normalize_or_zero();
            let mid = oc.position().translation.dot(x);
            let dir = if c.position().translation.dot(x) > mid { x } else { -x };
            let near = nearest(c.position(), s.half_extents, dir);
            let front = -nearest(oc.position(), q.half_extents, -dir);
            if dir == Vector::ZERO || near < dir.dot(oc.position().translation) || near > front { continue; }
            *m.normal = -dir * out;
            for c in m.solver_contacts.iter_mut() { c.dist = near - front; }
        }
        // (two vehicles crushed into one another further than they are tall still meet side on: neither lies on the other)
        if a.car && b.car && a.kg >= 400.0 && b.kg >= 400.0 && m.normal.y.abs() > 0.45 && ka != NONE && kb != NONE && m.solver_contacts.iter().any(|c| c.dist < -0.06) {
            if let (Some(p), Some(q)) = (ca.shape().as_cuboid(), cb.shape().as_cuboid()) {
                let (at, bt) = (ca.position(), cb.position());
                let mut best = (f32::INFINITY, Vector::ZERO);
                for x in [at.rotation * Vector::X, at.rotation * Vector::Z, bt.rotation * Vector::X, bt.rotation * Vector::Z] {
                    let x = Vector::new(x.x, 0.0, x.z).normalize_or_zero();
                    let x = if (bt.translation - at.translation).dot(x) < 0.0 { -x } else { x };
                    let over = -nearest(at, p.half_extents, -x) - nearest(bt, q.half_extents, x);
                    if x != Vector::ZERO && over < best.0 { best = (over, x); }
                }
                // (as far as their hollows let them; a car that has fallen on another's roof has none that way)
                let let_in: f32 = [(ka, ha), (kb, hb)].iter().filter_map(|(k, h)| {
                    let r = bodies.get((*h)?)?.position().rotation;
                    self.shells[*k as usize / PARTS].as_ref().map(|s| s.1.iter().filter(|m| (r * m.n).dot(best.1).abs() > 0.7).map(|m| m.deep).fold(0.0, f32::max))
                }).sum();
                if let_in > 0.1 && best.0 > 0.0 && best.0 < let_in + 0.3 {
                    *m.normal = best.1;
                    for c in m.solver_contacts.iter_mut() { c.dist = -best.0; }
                }
            }
        }
        // (a tyre rides up over the edge of a welded floor: it is not stopped by it)
        if (a.wheel && b.weld && !b.car) || (b.wheel && a.weld && !a.car) {
            let y = m.normal.y;
            if y.abs() > 0.45 && y.abs() < 0.95 { *m.normal = Vector::Y * y.signum(); }
        }
        let n = *m.normal;
        // (what is caving a shell in is slowed by the shell's own strength, shell.rs, not by its surface; and once it has
        // been caved in, its surface is where the hollow is)
        let lorry = (a.car && a.kg >= 400.0) || (b.car && b.kg >= 400.0);
        if !self.crushing.is_empty() && (n.y.abs() < 0.7 || !(a.ground || b.ground)) {
            let (mut into, mut met) = (false, false);
            for (k, h, c, o) in [(ka, ha, ca, hb), (kb, hb, cb, ha)] {
                if k == NONE { continue; }
                for q in self.crushing.iter().filter(|q| q.slot == k / PARTS as u32 && q.by == o) {
                    into = true;
                    if !q.room { continue; }
                    let (Some(w), Some(b)) = (h.and_then(|h| bodies.get(h)).map(|b| b.position()), c.shape().as_cuboid()) else { continue };
                    let dir = w.rotation * q.dir;
                    met |= dir.dot(n).abs() > 0.7 && nearest(c.position(), b.half_extents, dir) - w.transform_point(q.lead).dot(dir) > FURTHER;
                }
            }
            if into && !met { m.solver_contacts.clear(); return; }
        }
        for (k, h, oh) in [(ka, ha, b), (kb, hb, a)] {
            if k == NONE { continue; }
            let slot = k as usize / PARTS;
            let (Some(s), true) = (&self.shells[slot], oh.big && self.hot[k as usize].weld) else { continue };
            let Some(at) = h.and_then(|h| bodies.get(h)).map(|b| *b.position()) else { continue };
            m.solver_contacts.retain_mut(|c| {
                let d = shell::buckle(at.inverse_transform_point(c.anchor1), &s.1, &s.0, true);
                let l = d.length();
                if l < 0.015 { return true; }
                let along = (at.rotation * d).dot(n).abs();
                if along < 0.7 * l {
                    // (it is in the hollow, against the hollow's side; a hollow elsewhere lets nothing through here, and
                    // nothing as light as a motorbike slips by one)
                    if !lorry { c.dist = (c.dist + along).max(-0.06); return true; }
                    let mine = l < 0.05 || (n.y.abs() < 0.7 && !oh.car && -c.dist > l + 0.03);
                    if mine { c.dist = c.dist.max(-0.015); }
                    return mine;
                }
                c.dist += l;
                true
            });
        }
        if m.solver_contacts.is_empty() { return; }
        for (k, h, o) in [(ka, a, b), (kb, b, a)] {
            if !h.turns || !(o.ground || o.car || o.wheel) { continue; }
            if let Some((_, f)) = self.feet.iter().find(|f| f.0 == k / PARTS as u32) { m.solver_contacts.retain(|c| (c.anchor1 - *f).length() > 0.45); }
        }
        if m.solver_contacts.is_empty() { return; }
        // (two vehicles, or a vehicle and a shell, meet with their bodies, not with a tyre)
        if n.y.abs() < 0.7 && ((a.wheel && (b.car || b.weld || b.nail)) || (b.wheel && (a.car || a.weld || a.nail))) { m.solver_contacts.clear(); return; }
        // (an animal's legs give way under a bumper: it is the body that is met)
        if (a.limb && (b.car || b.wheel)) || (b.limb && (a.car || a.wheel)) { m.solver_contacts.clear(); return; }
        let vel = |r: Option<&RigidBody>, p: Vector| r.map_or(Vector::ZERO, |r| r.velocity_at_point(p));
        // the fastest of its points that will touch this step
        let (mut v, mut at, mut slide, mut touching) = (0.0f32, m.solver_contacts[0].anchor1, 0.0f32, false);
        for c in m.solver_contacts.iter() {
            let rel = vel(ba, c.anchor1) - vel(bb, c.anchor1);
            let vn = rel.dot(n);
            if c.dist <= vn.max(0.0) * DT + 0.002 {
                touching = true;
                if vn > v { v = vn; at = c.anchor1; }
                slide = slide.max((rel - n * vn).length());
            }
        }
        // (a vehicle that has got into something is eased out of it, not flung)
        // (a leaning post is not shoved further over by what is crushed round it)
        if (a.car || a.wheel || b.car || b.wheel) && n.y.abs() < 0.7 { let out = if a.turns || b.turns || a.post || b.post { 0.0 } else if (a.car && a.kg < 400.0) || (b.car && b.kg < 400.0) { -0.06 } else { -0.015 }; for c in m.solver_contacts.iter_mut() { c.dist = c.dist.max(out); } }
        *m.friction = self.grip(a, b, at);
        // (a tyre or a bumper against something light shoves it along: with the grip of a road it would lock on the block under it)
        if (a.wheel || a.car) && !b.ground && b.kg < 60.0 || (b.wheel || b.car) && !a.ground && a.kg < 60.0 { *m.friction *= 0.12; }
        // (the softer of the two says how much comes back)
        let soft = if a.hard < b.hard { a } else { b };
        // (and what is heavy and fast folds instead of bouncing)
        *m.restitution = if v > 0.6 && !((a.wheel || b.wheel) && n.y.abs() < 0.7) { soft.bounce * if a.big && b.big { (1.5 / v).min(1.0) } else { 1.0 } } else { 0.0 };
        if !touching { return; }
        if n.y.abs() < 0.7 {
            let light = |h: &Hot, r: Option<&RigidBody>| !h.ground && h.kg < 60.0 && !h.turns && r.is_some_and(|r| r.is_dynamic());
            // (ahead of it or behind, not brushing along its side)
            let ahead = |r: Option<&RigidBody>| r.is_some_and(|r| { let v = r.linvel(); v.dot(n).abs() > 0.35 * v.length() });
            for (h, k, o, r, me) in [(a, ka, b, bb, ba), (b, kb, a, ba, bb)] { if (h.car || h.wheel) && !light(o, r) && ahead(me) { let i = k as usize / PARTS; self.firm[i / 64].fetch_or(1 << (i % 64), Ordering::Relaxed); } }
        }
        if slide > 0.25 && v < V_BLOW {
            let mut s = self.slides.lock().unwrap();
            for (k, o) in [(ka, b.mat), (kb, a.mat)] { if k != NONE && s.len() < s.capacity() { s.push(Slide { key: k, other: o, speed: slide, p: at }); } }
        }
        if v < V_BLOW || (a.slick && b.ground) || (b.slick && a.ground) { return; }
        let inv = |r: Option<&RigidBody>| r.filter(|r| r.is_dynamic()).map_or(0.0, |r| 1.0 / r.mass().max(1e-4));
        let w = inv(ba) + inv(bb);
        if w <= 0.0 { return; }
        let e = 0.5 * v * v / w;
        // each takes its part of it by how soft it is
        let (sa, sb) = (1.15 - a.hard, 1.15 - b.hard);
        let share = [e * sa / (sa + sb), e * sb / (sa + sb)];
        let fate = |h: &Hot, o: &Hot, own: f32| {
            // (a wheel rolls flat what it can)
            if o.wheel && h.flat && w < 0.5 { return Fate::Broke; }
            let small = !o.big && !o.ground;
            // (what is blunt spreads the blow: a football on a bottle)
            let own = if o.hard < 0.3 && h.hard > 0.8 && small { own * 0.3 } else { own };
            let breaks = if small && o.hard > 0.5 { h.breaks.min(h.spot) } else { h.breaks };
            // (what holds it is felt by the whole blow, less through something soft, but for a tyre with its vehicle behind it; what it is made of by its share)
            let (b, l) = (own / breaks, own.max(e * 0.5) * if o.wheel && w < 0.007 { 1.0 } else { (o.hard * 2.0).clamp(0.25, 1.0) } / h.hold);
            // (struck by something big, it cannot be pushed harder than what holds it does, but it also has its own weight to get going)
            let broke = if l >= 1.0 && o.big { b >= 1.0 && (h.breaks < h.hold || 0.5 * h.kg * v * v >= h.breaks) } else { b >= 3.0 || (b >= 1.0 && b >= l) };
            let gives = if small && o.hard > 0.5 && h.spot.is_finite() { h.gives.min(h.spot * 0.05).max(1.0).min(h.gives) } else { h.gives };
            if broke { Fate::Broke } else if l >= 1.0 { Fate::Loosed } else if own >= gives { Fate::Gives } else { Fate::Stands }
        };
        let mut fates = [fate(a, b, share[0]), fate(b, a, share[1])];
        // two things that go into one another: a vehicle and anything as large that stays where it is or is shoved whole, a welded
        // thing and anything large on the move, a nailed frame and a vehicle
        let moves = |r: Option<&RigidBody>| r.is_some_and(|r| r.is_dynamic());
        let goes = |f: Fate| matches!(f, Fate::Broke | Fate::Loosed);
        let leans = (a.nail && b.car) || (b.nail && a.car);
        // (boards are pushed ahead of a bumper: they fold no steel)
        let stiff = |o: &Hot| o.weld || o.nail || o.post || !(0.3..0.56).contains(&o.hard);
        let level = n.y.abs() < 0.7;
        let snaps = |h: &Hot| h.post && e * 0.5 > SNAPS * h.hold / 0.08;
        let into = |h: &Hot, o: &Hot, f: Fate, r: Option<&RigidBody>| {
            if o.turns || h.turns || snaps(o) || snaps(h) { false }
            else if h.car { v > BUMPER && stiff(o) && if o.ground { level } else { o.big || o.kg > 60.0 } && (!goes(f) || o.post) && !o.wheel }
            // (wheels up on its floor go into nothing)
            else { h.weld && (o.big || o.wheel) && moves(r) && !goes(f) && v > 0.6 && (level || !o.wheel) }
        };
        let crush = (leans && v > 0.6) || into(a, b, fates[1], bb) || into(b, a, fates[0], ba);
        if crush { fates = [Fate::Stands; 2]; }
        // (what goes in goes in as wide as it touches, not at the corner that was there first)
        if crush { at = m.solver_contacts.iter().map(|c| c.anchor1).sum::<Vector>() / m.solver_contacts.len() as f32; }
        if crush || fates.iter().any(|f| goes(*f)) { m.solver_contacts.clear(); }
        let mut q = self.blows.lock().unwrap();
        if q.len() < q.capacity() { q.push(Blow { key: [ka, kb], mat: [a.mat, b.mat], body: [ha, hb], share, lim: [[a.gives, a.breaks], [b.gives, b.breaks]], fate: fates, e, mu: 1.0 / w, v, p: at, n, crush }); }
    }
}

/// a mark a blow left: where on the part and which way in (its own axes), how wide and how deep (m; 0 a crack)
#[derive(Clone, Copy)]
pub struct Mark { pub at: Vector, pub n: Vector, pub r: f32, pub deep: f32, pub seed: u32, /** half what drove it in, across and up: flat that far, then sloping out over r (a shell's) */ pub core: [f32; 2] }

#[derive(Clone)]
pub enum Form { Of(Shape), Solid(Box<Solid>) }

pub struct Part {
    pub form: Form,
    /// its number in its kind
    pub nth: u8,
    pub mat: u8,
    pub at: Pose,
    pub on: u64,
    pub hue: u32,
    pub v: [f32; f::N],
    pub kg: f32,
    pub solid: f32,
    pub outer: f32,
    pub half: Vector,
    pub col: ColliderHandle,
    pub gone: bool,
    /// how far to breaking the blows so far have brought it, 0 .. 1
    pub wear: f32,
    pub marks: Vec<Mark>,
    /// litres in it; whether its lid is off, and where it has split (its own axes)
    pub water: f32,
    pub open: bool,
    pub split: Option<Vector>,
}
pub struct Thing {
    pub root: u32,
    pub kind: u16,
    /// 0 as placed, 1 a part come away, 2 and on: pieces, and pieces of pieces
    pub age: u8,
    pub body: RigidBodyHandle,
    pub parts: Vec<Part>,
    pub serial: u32,
    pub dirty: bool,
    slick: bool,
    /// s until its brakes come on (a weight on wheels), until it is cleared away
    brake: f32,
    life: f32,
    slid: f32,
    wet: bool,
    soft: Option<SoftBodyHandle>,
    born: f64,
    /// its welded parts as one box, and where that is caved in (the thing's own axes)
    pub shell: Option<Shell>,
    /** how dented it was when it was last drawn (a vehicle's) */ pub seen: f32, pub bent: Vec<Mark>,
    /// folded over at its foot
    folded: bool,
    /// a vehicle: its first part its body, on wheels
    pub car: bool,
    /// how far a nailed frame's top has gone over (the thing's own axes)
    pub rack: Vector,
    /// what it swings on
    hinge: Option<ImpulseJointHandle>,
    poured: f32,
}
/// a thing as it was placed: what a break is put back to
#[derive(Clone)]
pub struct Placed { pub kind: u16, pub at: Pose, pub own: Vec<[f32; f::N]>, pub touched: bool }

#[derive(Clone, Copy)]
struct Grab { slot: usize, serial: u32, local: Vector, to: Vector, force: f32 }
#[derive(Clone, Copy)]
pub struct Tank { pub min: Vector, pub max: Vector }

// what happened, for the page: a type, where (x, y, z), then eight numbers
pub const EV_REC: usize = 12;
const EV_CAP: usize = 256;
/// a sound: its set, how loud (0 .. 1), 1 the harder recordings, the pitch, 1 a scrape or a roll
pub const EV_SOUND: f32 = 1.0;
/// dust: the material, how much (0 .. 1), which way
pub const EV_DUST: f32 = 2.0;
/// a part gave, came away or broke (2, 3, 4): the thing, its part, its material, what it took (J), what it stands (J), the speed (m/s), the depth (m)
pub const EV_FATE: f32 = 3.0;
/// into the water: how hard, how wide
pub const EV_SPLASH: f32 = 4.0;
/// a blow that left nothing: as EV_FATE
pub const EV_KNOCK: f32 = 5.0;
/// running out: litres since the last, which way (m/s), the material
pub const EV_POUR: f32 = 6.0;

pub struct Book {
    /// what was changed on a material, and on each part of a kind
    pub mats: Vec<[f32; f::N]>,
    pub kinds: Vec<Vec<[f32; f::N]>>,
    parent: Vec<usize>,
}
const UNSET: [f32; f::N] = [f32::NAN; f::N];
impl Book {
    fn new() -> Book {
        Book { mats: vec![UNSET; MATS.len()], kinds: (0..SAMPLE as usize + MATS.len()).map(|k| vec![UNSET; def(k as u16).len()]).collect(), parent: MATS.iter().map(|m| if m.parent.is_empty() { usize::MAX } else { by_id(m.parent) }).collect() }
    }
    /// a material's field and where it is from: 3 changed here, 4 its own, 5 its parent's
    pub fn mat(&self, m: usize, k: usize) -> (f32, u8) {
        let (mut at, mut up) = (m, 0u8);
        loop {
            let e = self.mats[at][k];
            if !e.is_nan() { return (e, if up == 0 { 3 } else { 5 }); }
            let t = if k < MAT_F { MATS[at].v[k] } else { f32::NAN };
            if !t.is_nan() { return (t, if up == 0 { 4 } else { 5 }); }
            at = self.parent[at];
            if at == usize::MAX { return (f32::NAN, 6); }
            up = 1;
        }
    }
    fn mover(&self, mut m: usize) -> f32 { while MATS[m].mover == 0.0 && self.parent[m] != usize::MAX { m = self.parent[m]; } MATS[m].mover }
    /// all of a part's fields and where each is from: 0 this one, 1 changed on the kind, 2 as the kind is made, then as `mat`, 6 plain
    pub fn part(&self, kind: u16, d: &PartDef, nth: usize, own: Option<&[f32; f::N]>) -> ([f32; f::N], [u8; f::N]) {
        let ed = self.kinds.get(kind as usize).and_then(|k| k.get(nth));
        let pick = |k: usize| -> Option<(f32, u8)> {
            if let Some(o) = own { if !o[k].is_nan() { return Some((o[k], 0)); } }
            if let Some(e) = ed { if !e[k].is_nan() { return Some((e[k], 1)); } }
            d.set.iter().find(|s| s.0 == k).map(|s| (s.1, 2))
        };
        let m = pick(f::MAT).unwrap_or((by_id(d.mat) as f32, 2));
        let row = (m.0 as usize).min(MATS.len() - 1);
        let plain = |k: usize| match k { f::TOUGH => 1.0, f::HOLD => HOLD_LOOSE, f::HOLD_J => 1e9, f::MOVER => self.mover(row), f::BACK => 1.0, _ => f32::NAN };
        let (mut v, mut from) = ([0.0; f::N], [6u8; f::N]);
        for k in 0..f::N {
            let r = if k == f::MAT { m } else { pick(k).unwrap_or_else(|| if k < MAT_F { self.mat(row, k) } else { (plain(k), 6) }) };
            v[k] = r.0;
            from[k] = r.1;
        }
        (v, from)
    }
}

/// a kind's parts: the playground's, a weight's to strike with, or a sample of a material in the shape it is mostly met in
pub fn def(kind: u16) -> Vec<PartDef> {
    if kind >= own::FIRST { return own::def(kind); }
    if kind >= SAMPLE {
        let Some(m) = MATS.get((kind - SAMPLE) as usize) else { return vec![] };
        let t = if m.v[f::THICK].is_nan() { 0.0 } else { m.v[f::THICK] * 0.0005 };
        let (shape, up) = match (m.look, m.id) {
            (_, "tyre") => (Shape::Ring(0.24, 0.085), 0.325),
            (_, "cloth") => (Shape::Cloth(0.6, 0.6, 11, 1), 0.02),
            (_, "foam" | "sack") => (Shape::Soft(0.3, 0.1, 0.2, 6), 0.1),
            (_, "bottle" | "pet") => (Shape::Round(0.036, 0.03, 0.11), 0.11),
            (_, "clay") => (Shape::Round(0.1, 0.15, 0.09), 0.09),
            (_, "polytank") => (Shape::Round(0.2, 0.2, 0.22), 0.22),
            (_, "bamboo" | "pole_steel" | "trunk" | "palm") => (Shape::Round(0.05, 0.05, 0.3), 0.3),
            (_, "chain_link" | "roofing" | "aluminium_sheet" | "car_body" | "container" | "kiosk_sheet" | "gate_steel") => (Shape::Cuboid(0.4, 0.4, 0.01), 0.4),
            (_, "granite") => (Shape::Stone(0.16, 0.13, 0.15), 0.13),
            (L_GLASS, _) => (Shape::Cuboid(0.35, 0.35, t.max(0.002)), 0.35),
            (L_CERAMIC, _) => (Shape::Cuboid(0.2, 0.2, t.max(0.004)), 0.2),
            (L_FRUIT, _) => (Shape::Ball(if m.id == "tomato" { 0.035 } else { 0.08 }), if m.id == "tomato" { 0.035 } else { 0.08 }),
            (L_WOOD, "plywood") => (Shape::Cuboid(0.35, 0.35, 0.006), 0.35),
            (L_WOOD, _) => (Shape::Cuboid(0.3, 0.06, 0.06), 0.06),
            (L_THATCH, _) => (Shape::Cuboid(0.3, 0.08, 0.2), 0.08),
            (L_CARD | L_PLASTIC, _) => (Shape::Cuboid(0.16, 0.16, 0.13), 0.16),
            _ => (Shape::Cuboid(0.15, 0.15, 0.15), 0.15),
        };
        return vec![PartDef { name: "sample", mat: m.id, shape, at: [0.0, up, 0.0], turn: [0.0; 3], on: 0, set: &[], hue: 0 }];
    }
    if kind >= RAM {
        let Some(r) = RAMS.get((kind - RAM) as usize) else { return vec![] };
        const TOUGH: &[(usize, f32)] = &[(f::TOUGH, 1e9)];
        if r.wheels { return kinds::vehicle(r); }
        let hurt = matches!(r.id, "stone" | "block");
        let v = vec![PartDef { name: r.name, mat: r.mat, shape: r.shape, at: [0.0, r.up, 0.0], turn: [0.0; 3], on: 0, set: if hurt { &[] } else { TOUGH }, hue: r.hue }];
        return v;
    }
    KINDS.get(kind as usize).map_or(vec![], |k| k.parts.to_vec())
}

/// a rough stone: a box with its corners struck off, the same for the same size and seed
pub fn rock(h: Vector, seed: u32) -> Solid {
    let mut d = Dice(seed ^ 0x51ed_270b);
    let mut s = Solid::cuboid(h);
    for _ in 0..18 {
        let n = Vector::new(d.s(), d.s(), d.s()).normalize_or(Vector::Y);
        let r = Vector::new(n.x * h.x, n.y * h.y, n.z * h.z).length();
        s.clip(n, r * (0.86 + 0.16 * d.f()));
    }
    s
}

/// is a box a plate: a sheet, a pane, a board
fn plate(h: Vector) -> bool { let m = h.x.min(h.y).min(h.z); m <= 0.026 && m < 0.2 * (h.x + h.y + h.z - m - h.x.max(h.y).max(h.z)) }
/// a shape's own volume of material, what it pushes aside, and half its extents
fn volumes(form: &Form, t: f32) -> (f32, f32, Vector) {
    use std::f32::consts::PI;
    match form {
        Form::Solid(s) => {
            let h = s.f.iter().flat_map(|f| f.p.iter()).fold(Vector::ZERO, |m, p| Vector::new(m.x.max(p.x.abs()), m.y.max(p.y.abs()), m.z.max(p.z.abs())));
            let v = s.weigh().0;
            (v, v, h)
        }
        Form::Of(s) => match *s {
            Shape::Cuboid(x, y, z) => {
                let h = Vector::new(x, y, z);
                let all = 8.0 * x * y * z;
                if t <= 0.0 { (all, all, h) }
                else if plate(h) { let v = all / (2.0 * x.min(y).min(z)) * t; (v, v, h) }
                else { ((8.0 * (x * y + y * z + z * x) * t).min(all), all, h) }
            }
            Shape::Round(a, b, h) => (round_volume(a, b, 2.0 * h, t), round_volume(a, b, 2.0 * h, 0.0), Vector::new(a.max(b), h, a.max(b))),
            Shape::Ball(r) => { let v = 4.0 / 3.0 * PI * r * r * r; (v, v, Vector::new(r, r, r)) }
            Shape::Ring(big, r) => (if t > 0.0 { 4.0 * PI * PI * big * r * t } else { 2.0 * PI * PI * big * r * r }, 2.0 * PI * PI * big * r * r, Vector::new(big + r, big + r, r)),
            Shape::Stone(x, y, z) => { let v = rock(Vector::new(x, y, z), 7).weigh().0; (v, v, Vector::new(x, y, z)) }
            Shape::Cloth(x, z, _, _) => (4.0 * x * z * t.max(0.0003), 4.0 * x * z * t.max(0.0003), Vector::new(x, 0.01, z)),
            Shape::Soft(x, y, z, _) => (8.0 * x * y * z, 8.0 * x * y * z, Vector::new(x, y, z)),
        },
    }
}
fn collider(form: &Form) -> Option<ColliderBuilder> {
    Some(match form {
        Form::Solid(s) => {
            // (drawn in a hair from its neighbours, so pieces just cut do not start inside one another)
            let c = s.weigh().1;
            let p: Vec<Vector> = s.points().iter().map(|p| c + (*p - c) * 0.97).collect();
            ColliderBuilder::convex_hull(&p)?
        }
        Form::Of(s) => match *s {
            Shape::Cuboid(x, y, z) => ColliderBuilder::cuboid(x, y, z),
            Shape::Round(a, b, h) if (a - b).abs() < 1e-3 => ColliderBuilder::cylinder(h, a),
            Shape::Round(a, b, h) => ColliderBuilder::convex_hull(&Solid::round(a, b, h, 14).points())?,
            Shape::Ball(r) => ColliderBuilder::ball(r),
            Shape::Ring(big, r) => ColliderBuilder::cylinder(r * 0.86, big + r).rotation(Vector::new(std::f32::consts::FRAC_PI_2, 0.0, 0.0)),
            Shape::Stone(x, y, z) => ColliderBuilder::convex_hull(&rock(Vector::new(x, y, z), 7).points())?,
            Shape::Cloth(..) => return None,
            Shape::Soft(x, y, z, _) => ColliderBuilder::cuboid(x, y, z),
        },
    })
}
pub fn pose_of(at: [f32; 3], turn: [f32; 3]) -> Pose {
    let r = turn.map(f32::to_radians);
    let q = Rotation::from_rotation_z(r[2]) * Rotation::from_rotation_y(r[1]) * Rotation::from_rotation_x(r[0]);
    Pose::from_parts(Vector::new(at[0], at[1], at[2]), q)
}

pub struct Matter {
    pub book: Book,
    pub caps: Caps,
    pub things: Vec<Option<Thing>>,
    pub placed: Vec<Option<Placed>>,
    hook: Hook,
    spare_blows: Vec<Blow>,
    spare_slides: Vec<Slide>,
    spare_push: Vec<(Vector, Vector)>,
    /// the vehicles on the move and how each was going before the step
    going: Vec<(usize, Vector)>,
    /// pieces cut this step
    fresh: usize,
    pub ev: Vec<f32>,
    pub tank: Option<Tank>,
    /// 0 dry .. 1 pouring; how much of it is felt
    pub rain: f32,
    pub rain_felt: f32,
    grab: Option<Grab>,
    crush: Vec<Crush>,
    /// what the posts that lean turn on
    pegs: Vec<Peg>,
    serial: u32,
    /// when each sound set was last heard, how loud, and what the last fifth of a second played
    heard: [(f64, f32); SETS.len()],
    played: Vec<f64>,
    scraped: Vec<f64>,
    /// two things that met, when and how hard; whose pieces were heard landing, and when
    met: Vec<((u32, u32), f64, f32)>,
    landed: Vec<(u32, f64)>,
    pub soft_live: usize,
    /// blows, breaks, and pieces made since the start, and the most contacts read in a step
    pub count: [u32; 3],
}

/// a soft thing and every piece torn off it, and off those
pub fn sheets(ph: &Phys, s: SoftBodyHandle) -> Vec<SoftBodyHandle> {
    let (mut o, mut i) = (vec![s], 0);
    while i < o.len() { if let Some(b) = ph.w.soft_bodies.get(o[i]) { o.extend_from_slice(b.pieces()); } i += 1; }
    o.retain(|s| ph.w.soft_bodies.get(*s).is_some());
    o
}

impl Matter {
    pub fn new(caps: Caps) -> Matter {
        let n = MATS.len();
        let mut pair = vec![0u8; n * n];
        for (k, p) in PAIRS.iter().enumerate() {
            let (a, b) = (by_id(p.0), by_id(p.1));
            pair[a * n + b] = k as u8 + 1;
            pair[b * n + a] = k as u8 + 1;
        }
        let mut m = Matter {
            book: Book::new(), caps, things: (0..SLOTS).map(|_| None).collect(), placed: vec![],
            hook: Hook { hot: vec![BLANK; SLOTS * PARTS], mats: vec![BLANK; n], pair, wet: 0.0, puddles: Vec::with_capacity(16), blows: Mutex::new(Vec::with_capacity(128)), slides: Mutex::new(Vec::with_capacity(256)), firm: std::array::from_fn(|_| AtomicU64::new(0)), feet: Vec::with_capacity(16), shells: (0..SLOTS).map(|_| None).collect(), crushing: Vec::with_capacity(16) },
            spare_blows: Vec::with_capacity(128), spare_slides: Vec::with_capacity(256), spare_push: Vec::with_capacity(9 * PARTS), going: Vec::with_capacity(32), fresh: 0, ev: Vec::with_capacity(EV_CAP * EV_REC), tank: None, rain: 0.0, rain_felt: 0.6,
            grab: None, crush: Vec::with_capacity(16), pegs: vec![], serial: 0, heard: [(-1.0, 0.0); SETS.len()], played: Vec::with_capacity(32), scraped: Vec::with_capacity(8), met: Vec::with_capacity(64), landed: Vec::with_capacity(32), soft_live: 0, count: [0; 3],
        };
        m.materials();
        m
    }

    /// the materials' own rows of the hook's table, after a change to one
    pub fn materials(&mut self) {
        for m in 0..MATS.len() {
            let g = |k: usize| self.book.mat(m, k).0;
            self.hook.mats[m] = Hot { mat: m as u8, dry: g(f::DRY), wet: g(f::WET), bounce: g(f::BOUNCE), hard: g(f::HARD), ..BLANK };
        }
    }
    pub fn puddles(&self) -> &[Puddle] { &self.hook.puddles }
    pub fn dry_up(&mut self) { self.hook.puddles.clear(); }

    fn say(&mut self, t: f32, p: Vector, r: [f32; 8]) {
        if self.ev.len() < EV_CAP * EV_REC { self.ev.extend_from_slice(&[t, p.x, p.y, p.z]); self.ev.extend_from_slice(&r); }
    }

    // ---- making things
    fn make_part(&self, kind: u16, nth: usize, d: &PartDef, own: Option<&[f32; f::N]>) -> Part {
        let (v, _) = self.book.part(kind, d, nth, own);
        let form = Form::Of(d.shape);
        let (solid, outer, half) = volumes(&form, v[f::THICK] * 0.001);
        let kg = if v[f::KG].is_nan() { solid * v[f::DENSITY] } else { v[f::KG] };
        let water = KINDS.get(kind as usize).filter(|k| k.fill.1 > 0.0 && v[f::WAY] == SPLITS && k.parts.iter().position(|p| matches!(p.mat, "polytank" | "jerrycan")) == Some(nth)).map_or(0.0, |k| k.fill.1);
        Part { form, nth: nth as u8, mat: v[f::MAT] as u8, at: pose_of(d.at, d.turn), on: d.on, hue: d.hue, v, kg: kg.max(0.001), solid, outer, half, col: ColliderHandle::invalid(), gone: false, wear: 0.0, marks: vec![], water, open: false, split: None }
    }
    /// J a part takes before it gives and before it breaks
    pub fn limits(p: &Part) -> (f32, f32) {
        let l = |h: f32| (h.min(LOCAL) / h.max(1e-4)).min(1.0);
        let vol = p.solid * match p.form { Form::Of(Shape::Cuboid(..)) => l(p.half.x) * l(p.half.y) * l(p.half.z), _ => 1.0 };
        let (g, b) = (p.v[f::GIVES] * 1000.0 * vol * p.v[f::TOUGH], p.v[f::BREAKS] * 1000.0 * vol * p.v[f::TOUGH]);
        (g, b.max(g))
    }
    /// does it go to pieces, or only bend, squash and come away
    fn goes(p: &Part) -> bool { !matches!(p.v[f::WAY], w if w == HOLDS || w == DENTS || w == SQUASHES || w == SAGS) && p.split.is_none() && !matches!(p.form, Form::Of(Shape::Cloth(..) | Shape::Soft(..))) }
    fn heat(&mut self, slot: usize) {
        let Some(t) = &self.things[slot] else { return };
        for k in 0..PARTS { self.hook.hot[slot * PARTS + k] = BLANK; }
        let turns = t.hinge.is_some();
        let falls = self.pegs.iter().any(|p| p.slot == slot && p.serial == t.serial && !p.still);
        for (k, p) in t.parts.iter().enumerate().filter(|(_, p)| !p.gone) {
            let (g, b) = Self::limits(p);
            let id = MATS[p.mat as usize].id;
            let hold = p.v[f::HOLD];
            let small = t.age >= 3 || (t.age >= 2 && p.half.x.max(p.half.y).max(p.half.z) < 0.07);
            let goes = Self::goes(p) && !small && hold != HOLD_ROOT;
            let worn = 1.0 - 0.6 * p.wear;
            let alone = t.age > 0 || t.parts.len() == 1 && hold == HOLD_LOOSE;
            let held = if turns { p.v[f::HOLD_J].max(1.0) * 40.0 }
                else if falls { f32::INFINITY }
                else if hold == HOLD_ROOT && (t.age == 0 || t.folded) { p.v[f::HOLD_J] * 0.08 }
                else if alone || hold == HOLD_FIXED || hold == HOLD_WELD || (k == 0 && hold == HOLD_LOOSE) { f32::INFINITY }
                else if Self::goes(p) || hold == HOLD_HINGE || hold == HOLD_NAIL { p.v[f::HOLD_J] } else { p.v[f::HOLD_J].min(b.max(1.0)) };
            // (where a hammer lands: a hand's breadth or two of it, through its whole thickness)
            let thin = p.half.x.min(p.half.y).min(p.half.z) * 2.0;
            let spot = if goes { (p.v[f::BREAKS] * 1000.0 * (0.0625 * if p.v[f::THICK] > 0.0 && plate(p.half) { p.v[f::THICK] * 0.001 } else { thin }).min(p.solid) * p.v[f::TOUGH].min(1.6) * if p.v[f::WAY] == DICES { 3.0 } else { 1.0 }).min(b) * worn } else { f32::INFINITY };
            let hurt = p.v[f::TOUGH] < 1e6 && t.age < 2;
            let most = p.half.x.max(p.half.y).max(p.half.z);
            self.hook.hot[slot * PARTS + k] = Hot {
                mat: p.mat, dry: p.v[f::DRY], wet: p.v[f::WET], bounce: p.v[f::BOUNCE], hard: p.v[f::HARD], gives: if hurt { g } else { f32::INFINITY }, breaks: if goes { b * worn } else { f32::INFINITY }, hold: held, kg: p.kg, spot,
                weld: t.shell.is_some() && hold == HOLD_WELD, nail: t.shell.is_some() && hold == HOLD_NAIL && t.rack.length() < LEANT * 0.97, car: t.car && hold == HOLD_WELD, big: most > 0.3 && p.kg > 8.0,
                wheel: t.car && id == "tyre", flat: most < 0.3 && matches!(id, "card" | "pet" | "produce" | "tomato" | "plastic") && t.age < 2, limb: id == "flesh" && p.half.x.min(p.half.z) < 0.09 && !alone,
                turns: turns || falls, post: hold == HOLD_ROOT && t.age == 0 && p.kg * p.half.y * p.half.y > 70.0,
                ground: false, slick: t.slick };
        }
    }
    fn free(&mut self, ph: &mut Phys) -> Option<usize> {
        if let Some(k) = self.things.iter().position(|t| t.is_none()) { return Some(k); }
        self.oldest().map(|k| { self.remove(ph, k); k })
    }
    /// the piece that has lain longest
    fn oldest(&self) -> Option<usize> { self.things.iter().enumerate().filter_map(|(k, t)| t.as_ref().filter(|t| t.age > 1).map(|t| (k, t.born))).min_by(|a, b| a.1.total_cmp(&b.1)).map(|a| a.0) }
    pub fn remove(&mut self, ph: &mut Phys, slot: usize) {
        let Some(t) = self.things[slot].take() else { return };
        if let Some(s) = t.soft { for s in sheets(ph, s) { ph.w.remove_soft_body(s); } self.soft_live -= 1; }
        ph.w.remove_body(t.body);
        self.pegs.retain(|q| { let mine = q.slot == slot && q.serial == t.serial; if mine { ph.w.remove_body(q.body); } !mine });
        for k in 0..PARTS { self.hook.hot[slot * PARTS + k] = BLANK; }
        self.hook.shells[slot] = None;
        if self.grab.is_some_and(|g| g.slot == slot) { self.grab = None; }
    }

    /// parts into one body: fixed when any of them is held
    fn insert(&mut self, ph: &mut Phys, root: u32, kind: u16, age: u8, at: Pose, mut parts: Vec<Part>) -> Option<usize> {
        let slot = self.free(ph)?;
        let fixed = age == 0 && parts.iter().any(|p| matches!(p.v[f::HOLD], h if h < HOLD_LOOSE || h == HOLD_ROOT || h == HOLD_NAIL));
        let car = age == 0 && parts[0].v[f::HOLD] == HOLD_WELD && MATS[parts[0].mat as usize].id == "car_body" && parts.len() > 2;
        let shell = if age == 0 { Shell::of(&parts) } else { None };
        let fast = kind >= RAM && kind < SAMPLE;
        // (the air holds back what is light for its size: a chair or a sheet does not fly as a stone does)
        let (all, face) = parts.iter().fold((0.0f32, 0.0f32), |(m, a), p| { let h = p.half; (m + p.kg, a + 2.0 * (h.x * h.y).max(h.x * h.z).max(h.y * h.z)) });
        let air = if car { 0.02 } else { (6.0 * face / all.max(0.01)).clamp(0.03, 0.8) };
        let b = if fixed { RigidBodyBuilder::fixed() } else { RigidBodyBuilder::dynamic().linear_damping(air).angular_damping(0.35).ccd_enabled(fast || age < 2) };
        let body = ph.w.insert_body(b.pose(at));
        // (a cloth or a soft thing bends for as many as the preset has; past that it keeps its shape)
        let mut soft = None;
        for (k, p) in parts.iter_mut().enumerate() {
            if p.v[f::HOLD] == HOLD_GHOST { continue; }
            if soft.is_none() && self.soft_live < self.caps.soft {
                soft = self.bend(ph, at, p, k, slot);
                if soft.is_some() { self.soft_live += 1; continue; }
            }
            let Some(c) = collider(&p.form) else { continue };
            let extra = c.position;
            let c = c.position(p.at * extra).mass(p.kg).friction(p.v[f::DRY]).collision_groups(groups(G_DEBRIS, G_ALL))
                .active_hooks(ActiveHooks::MODIFY_SOLVER_CONTACTS).user_data(MINE | mat_bits(p.mat as usize) | (slot * PARTS + k) as u128);
            p.col = ph.w.insert_collider(c, Some(body));
        }
        self.serial += 1;
        self.things[slot] = Some(Thing { root, kind, age, body, parts, serial: self.serial, dirty: true, slick: false, brake: f32::INFINITY, life: f32::INFINITY, slid: 0.0, wet: false, soft, born: ph.time, shell, seen: 0.0, bent: vec![], folded: false, car, rack: Vector::ZERO, hinge: None, poured: 0.0 });
        self.heat(slot);
        Some(slot)
    }
    fn bend(&self, ph: &mut Phys, at: Pose, p: &Part, k: usize, slot: usize) -> Option<SoftBodyHandle> {
        let w = at * p.at;
        let tag = MINE | mat_bits(p.mat as usize) | (slot * PARTS + k) as u128;
        let b = match p.form {
            Form::Of(Shape::Cloth(x, z, n, how)) => {
                let n = n as usize;
                let (du, dv) = (w.rotation * Vector::new(2.0 * x / (n - 1) as f32, 0.0, 0.0), w.rotation * Vector::new(0.0, 0.0, 2.0 * z / (n - 1) as f32));
                let mut m = SoftBodyMaterial::default();
                // (a woven sheet: hardly stretches, hardly minds being folded, tears when pulled well past its length)
                m.edge_softness = SpringCoefficients::new(24.0, 1.0);
                m.bend_softness = SpringCoefficients::new(1.2, 0.6);
                m.tear_strain = Some(0.6 * p.v[f::TOUGH]);
                let b = SoftBodyBuilder::cloth(w.transform_point(Vector::new(-x, 0.0, -z)), du, dv, n, n).mass(p.kg.max(0.4)).material(m).linear_damping(0.9);
                if how == 0 { b.pinned_particles([0u32, (n - 1) as u32, (n * (n - 1)) as u32, (n * n - 1) as u32]) } else { b }
            }
            Form::Of(Shape::Soft(x, y, z, n)) => {
                let mut m = SoftBodyMaterial::default();
                let foam = p.v[f::DENSITY] < 200.0;
                m.edge_softness = SpringCoefficients::new(if foam { 7.0 } else { 14.0 }, 1.2);
                m.volume_softness = SpringCoefficients::new(if foam { 6.0 } else { 20.0 }, 1.5);
                let (nx, ny, nz) = (n as usize, 3, (n as usize * 2 / 3).max(3));
                let u = |i: usize, n: usize| i as f32 / (n - 1) as f32 * 2.0 - 1.0;
                let at: Vec<Vector> = (0..nx * ny * nz).map(|i| w.transform_point(Vector::new(u(i / (ny * nz), nx) * x, u(i / nz % ny, ny) * y, u(i % nz, nz) * z))).collect();
                SoftBodyBuilder::cuboid(Vector::ZERO, Vector::new(x, y, z), nx, ny, nz).positions(at).mass(p.kg).material(m)
            }
            _ => return None,
        };
        let h = ph.w.insert_soft_body(b);
        let root = ph.w.soft_bodies.get(h)?.root_body();
        let cols: Vec<ColliderHandle> = ph.w.bodies.get(root)?.colliders().to_vec();
        for c in cols { if let Some(c) = ph.w.colliders.get_mut(c) { c.user_data = tag; c.set_friction(p.v[f::DRY]); c.set_collision_groups(groups(G_DEBRIS, G_ALL)); } }
        Some(h)
    }

    /// a kind placed (its number to call it by), and made again as it was placed
    pub fn place(&mut self, ph: &mut Phys, id: u32, p: Placed) {
        if self.placed.len() <= id as usize { self.placed.resize(id as usize + 1, None); }
        self.placed[id as usize] = Some(p);
        self.restore(ph, id);
    }
    pub fn restore(&mut self, ph: &mut Phys, id: u32) -> Option<usize> {
        for k in 0..SLOTS { if self.things[k].as_ref().is_some_and(|t| t.root == id) { self.remove(ph, k); } }
        let p = self.placed.get_mut(id as usize)?.as_mut()?;
        p.touched = false;
        let p = p.clone();
        let parts = def(p.kind).iter().enumerate().map(|(k, d)| self.make_part(p.kind, k, d, p.own.get(k))).collect();
        self.insert(ph, id, p.kind, 0, p.at, parts)
    }
    pub fn unplace(&mut self, ph: &mut Phys, id: u32) {
        for k in 0..SLOTS { if self.things[k].as_ref().is_some_and(|t| t.root == id) { self.remove(ph, k); } }
        if let Some(p) = self.placed.get_mut(id as usize) { *p = None; }
    }
    /// what was broken or moved comes back once nobody is near it: `near` m from where it stood and from where it is now
    pub fn away(&mut self, ph: &mut Phys, x: f32, z: f32, near: f32) -> u32 {
        let far = |p: Vector| (p.x - x).powi(2) + (p.z - z).powi(2) > near * near;
        let mut n = 0;
        for id in 0..self.placed.len() as u32 {
            let Some(p) = &self.placed[id as usize] else { continue };
            let moved = self.slot_of(id).is_none_or(|s| { let q = ph.w.bodies[self.things[s].as_ref().unwrap().body].translation(); (q - p.at.translation).length() > 0.3 });
            if !(p.touched || moved) || !far(p.at.translation) { continue; }
            if p.own.iter().any(|o| o[f::BACK] == 0.0) || self.book.kinds[p.kind as usize].iter().any(|o| o[f::BACK] == 0.0) { continue; }
            if self.things.iter().flatten().any(|t| t.root == id && !far(ph.w.bodies[t.body].translation())) { continue; }
            self.restore(ph, id);
            n += 1;
        }
        n
    }
    pub fn slot_of(&self, id: u32) -> Option<usize> { self.things.iter().position(|t| t.as_ref().is_some_and(|t| t.root == id && t.age == 0)) }

    /// something sent on its way: a thing thrown, or a weight to strike with
    pub fn throw(&mut self, ph: &mut Phys, kind: u16, at: Pose, vel: Vector, kg: f32, life: f32) -> Option<usize> {
        let mut parts: Vec<Part> = def(kind).iter().enumerate().map(|(k, d)| self.make_part(kind, k, d, None)).collect();
        for p in parts.iter_mut() { if p.v[f::HOLD] != HOLD_WELD { p.v[f::HOLD] = HOLD_LOOSE; } }
        // (a weight to strike with weighs what its list says, unless told another)
        let kg = if kg > 0.0 || !(RAM..SAMPLE).contains(&kind) { kg } else { RAMS[(kind - RAM) as usize].kg };
        if kg > 0.0 { let all: f32 = parts.iter().skip(1).map(|p| p.kg).sum(); parts[0].kg = (kg - all).max(kg * 0.5); }
        let wheels = kind >= RAM && kind < SAMPLE && RAMS[(kind - RAM) as usize].wheels;
        // (a wheel exactly on the ground has no way up yet: it may be told any, and stop the car dead)
        let at = if wheels { Pose::from_translation(Vector::new(0.0, 0.006, 0.0)) * at } else { at };
        let slot = self.insert(ph, NONE, kind, 0, at, parts)?;
        let t = self.things[slot].as_mut()?;
        t.slick = wheels;
        t.life = life;
        if let Some(b) = ph.w.bodies.get_mut(t.body) {
            // (springs and wheels keep a vehicle down: a plain box would be flipped by what it runs over)
            if wheels { b.set_angular_damping(5.0); }
            b.set_linvel(vel, true);
            // (fast and small: what it will reach within the step is met now, or it is through a pane or a sheet between two steps)
            if !wheels { b.set_soft_ccd_prediction(vel.length() * DT * 1.25); }
            if kind == RAM + 3 || kind < RAM || kind >= SAMPLE { b.set_angvel(Vector::new(vel.z, 0.6, -vel.x) * 0.5, true); }
        }
        self.heat(slot);
        Some(slot)
    }

    // ---- what a blow does
    fn sound(&mut self, now: f64, p: Vector, set: usize, loud: f32, hard: bool, pitch: f32) {
        if set == 0 || set >= SETS.len() || loud < 0.012 { return; }
        // (the same stuff struck twice in a twentieth of a second is one sound, the louder)
        let h = &mut self.heard[set];
        if now - h.0 < 0.05 && loud <= h.1 * 1.15 { return; }
        self.played.retain(|t| now - *t < 0.2);
        if self.played.len() >= self.caps.voices { return; }
        *h = (now, loud);
        self.played.push(now);
        self.say(EV_SOUND, p, [set as f32, loud.min(1.0), hard as u8 as f32, pitch.clamp(0.4, 2.4), 0.0, 0.0, 0.0, 0.0]);
    }
    /// how loud so many J are: 4 dB for every ten times, all of it at 100 kJ
    fn loudness(e: f32) -> f32 { 10f32.powf((e.max(1e-4).log10() - 5.0) * 0.2).min(1.0) }
    /// deeper for what is heavier than what was recorded
    fn pitch(set: usize, kg: f32) -> f32 { let (r, up) = RECORDED[set.min(20)]; (r / kg.max(0.001)).powf(1.0 / 6.0).clamp(0.75, 1.35) * up }
    /// (a small stone is played no higher than a recording bears)
    fn held(pitch: f32) -> f32 { pitch.clamp(0.55, 1.5) }
    /// what a blow is heard as: of the two sides the one that sheds sound better leads, the other only if it is near as loud
    /// and another recording; two things meet once in a quarter of a second, and a break has three of its pieces heard
    fn ring(&mut self, now: f64, b: &Blow) {
        let of = |k: u32| if k == NONE { NONE } else { k / PARTS as u32 };
        // (what is knocked off is heard for itself, not with the weight of all it was fixed to)
        let mut be = b.e;
        for s in 0..2 {
            if b.key[s] == NONE || !matches!(b.fate[s], Fate::Loosed) { continue; }
            let h = &self.hook.hot[b.key[s] as usize];
            if let Some(p) = self.things[of(b.key[s]) as usize].as_ref().and_then(|t| t.parts.get(b.key[s] as usize % PARTS)) { be = be.min(p.kg * b.v * b.v + h.hold); }
        }
        if be <= E_HEARD { return; }
        let two = (of(b.key[0]).min(of(b.key[1])), of(b.key[0]).max(of(b.key[1])));
        self.met.retain(|m| now - m.1 < 0.25);
        if self.met.iter().any(|m| m.0 == two && be < m.2 * 4.0) { return; }
        // (set, hard, level before the voices are weighed, pitch, voice)
        let mut say = [(0usize, false, 0.0f32, 1.0f32, 0.0f32); 2];
        let mut kgs = [f32::INFINITY; 2];
        let mut bits = NONE;
        for s in 0..2 {
            let (key, o) = (b.key[s], 1 - s);
            let oh = if b.key[o] == NONE { self.hook.mats[b.mat[o] as usize].hard } else { self.hook.hot[b.key[o] as usize].hard };
            let broke = matches!(b.fate[s], Fate::Broke);
            if key == NONE {
                let g = |k: usize| self.book.mat(b.mat[s] as usize, k).0;
                let set = g(f::SOUND) as usize;
                say[s] = (set, true, g(f::LOUD) * (0.35 + 0.65 * oh), g(f::PITCH) * RECORDED[set.min(20)].1, 0.15);
                continue;
            }
            let (slot, k) = (key as usize / PARTS, key as usize % PARTS);
            let Some(t) = self.things[slot].as_ref() else { continue };
            let Some(p) = t.parts.get(k).filter(|p| !p.gone) else { continue };
            let h = &self.hook.hot[key as usize];
            // (welded parts sound as the one thing they are)
            let kg = if h.car || h.weld { t.parts.iter().filter(|q| !q.gone).map(|q| q.kg).sum() } else { p.kg };
            kgs[s] = kg;
            let (mut set, mut pitch, mut loud) = (p.v[f::SOUND] as usize, p.v[f::PITCH], p.v[f::LOUD]);
            let mut voice = match set {
                heard::VEHICLE => 1.0,
                heard::GLASS => 0.9,
                heard::FLESH => 0.5,
                11..=14 | heard::GROUND | heard::SAND | 18 => 0.25,
                _ if p.v[f::THICK] > 0.0 => 1.0,
                _ => 0.6 - 0.35 * ((kg / 20.0).max(1.0).ln() / 2.3).min(1.0),
            };
            let mut hard = broke || if set == heard::VEHICLE || set == heard::CONTAINER { be > 2000.0 } else { be > 12.0 };
            if p.water > 0.0 { (set, voice, hard) = (heard::FULL, 0.5, false); }
            if t.age > 1 { bits = t.root; hard = false; loud *= 0.3; }
            // (a windscreen cracks and hangs together: heard as glass, though it is never broken)
            else if p.v[f::WAY] == SAGS && matches!(b.fate[s], Fate::Gives) { hard = true; loud *= 0.6; }
            // (a pane or a pot that holds: a dull knock, not its breaking)
            else if !broke && (set == heard::GLASS || set == heard::CERAMIC) { (set, hard) = (heard::MASONRY, false); pitch *= 1.3; loud *= 0.5; }
            if broke { voice = (voice * 2.0).min(1.0); }
            say[s] = (set, hard, loud * (0.35 + 0.65 * oh), pitch * Self::pitch(set, kg), voice);
        }
        for s in 0..2 { if matches!(b.fate[1 - s], Fate::Broke) && !matches!(b.fate[s], Fate::Broke) && say[s].0 != heard::VEHICLE { say[s].4 *= 0.5; } }
        // (what is light is not heard in the ground)
        for s in 0..2 { if b.key[s] == NONE && kgs[1 - s] < 5.0 { say[s].4 = 0.0; } }
        if bits != NONE {
            self.landed.retain(|l| now - l.1 < 1.0);
            if self.landed.iter().filter(|l| l.0 == bits).count() >= 3 { return; }
            self.landed.push((bits, now));
        }
        let most = say[0].4.max(say[1].4);
        if most <= 0.0 { return; }
        if self.met.len() < 64 { self.met.push((two, now, be)); }
        let e = Self::loudness(be);
        let l = [0, 1].map(|s| e * say[s].2 * say[s].4 / most);
        let first = (l[1] > l[0]) as usize;
        for s in [first, 1 - first] {
            if s != first && (l[s] < l[first] * 0.25 || (say[s].0 == say[first].0 && say[s].1 == say[first].1)) { continue; }
            self.sound(now, b.p, say[s].0, l[s], say[s].1, Self::held(say[s].3));
        }
    }

    fn blow(&mut self, ph: &mut Phys, b: &Blow) {
        self.count[0] += 1;
        let now = ph.time;
        self.ring(now, b);
        if cfg!(test) && std::env::var("TRACE").is_ok() { let nm = |k: u32| if k == NONE { "ground".into() } else { self.things[k as usize / PARTS].as_ref().map_or("-".into(), |t| format!("{}:{}{}/{}", def(t.kind)[t.parts[k as usize % PARTS].nth as usize].name, k as usize % PARTS, if t.age > 0 { "*" } else { "" }, t.kind)) }; eprintln!("  t{:.3} {} x {} v{:.1} e{:.0} mu{:.0} share{:?} {:?} crush{} n{:.2?} p{:.2?}", now, nm(b.key[0]), nm(b.key[1]), b.v, b.e, b.mu, b.share.map(|x| x as i32), b.fate, b.crush, b.n.to_array(), b.p.to_array()); }
        for s in 0..2 {
            let (key, o) = (b.key[s], 1 - s);
            let (slot, k) = (key as usize / PARTS, key as usize % PARTS);
            if key != NONE && self.things[slot].as_ref().and_then(|t| t.parts.get(k)).is_none_or(|p| p.gone) { continue; }
            if key == NONE { continue; }
            let broke = matches!(b.fate[s], Fate::Broke);
            // (the way the other side drives into this one)
            let dir = if s == 1 { b.n } else { -b.n };
            let t = self.things[slot].as_ref().unwrap();
            let (root, nth, p, age) = (t.root, t.parts[k].nth, &t.parts[k], t.age);
            let ((g, br), [g0, br0]) = (Self::limits(p), b.lim[s]);
            let mat = p.mat;
            let h = self.hook.hot[key as usize];
            if b.share[s] > 0.4 || b.fate[s] != Fate::Stands {
                let stands = if b.fate[s] == Fate::Loosed { h.hold } else { br0 };
                let id = if root == NONE || (age > 1 && b.fate[s] == Fate::Stands) { -1.0 } else { root as f32 };
                let code = match b.fate[s] { Fate::Stands => 1.0, Fate::Gives => 2.0, Fate::Loosed => 3.0, Fate::Broke => 4.0 };
                self.say(if code < 2.0 { EV_KNOCK } else { EV_FATE }, b.p, [id, nth as f32, mat as f32, if b.fate[s] == Fate::Loosed { b.share[0].max(b.share[1]).max(b.e * 0.5) } else { b.share[s] }, stands.min(1e9), b.v, code, g0.min(1e9)]);
            }
            if b.fate[s] != Fate::Stands || b.crush { self.touch(root); }
            if let Some(t) = self.things[slot].as_mut() { if t.slick && b.key[o] != NONE { t.brake = t.brake.min(0.5); } }
            if b.crush { continue; }
            match b.fate[s] {
                Fate::Stands => {}
                // (what gave way before it did has dented it already, by what that took)
                Fate::Gives if h.car && matches!(b.fate[o], Fate::Loosed | Fate::Broke) => {}
                Fate::Gives if h.weld => self.cave(ph, slot, k, b, s, b.share[s]),
                Fate::Gives => self.mark(ph, slot, k, b, o, dir, b.share[s], g, br),
                Fate::Broke if h.flat && b.key[o] != NONE && self.hook.hot[b.key[o] as usize].wheel => { self.flatten(ph, slot, k, b); return; }
                Fate::Loosed | Fate::Broke => {
                    let small = b.key[o] != NONE && !self.hook.hot[b.key[o] as usize].big;
                    let lost = if broke { if small { h.breaks.min(h.spot) } else { h.breaks } } else if self.things[slot].as_ref().is_some_and(|t| t.parts[k].v[f::WAY] == CRUMBLES) { h.hold * 0.25 } else { h.hold };
                    self.came(ph, slot, k, b, o, dir, lost, broke);
                }
            }
        }
        if b.crush { self.clash(ph, b); }
    }
    fn touch(&mut self, root: u32) { if root != NONE { if let Some(Some(p)) = self.placed.get_mut(root as usize) { p.touched = true; } } }

    /// a dent or a crack where it was struck
    #[allow(clippy::too_many_arguments)]
    fn mark(&mut self, ph: &Phys, slot: usize, k: usize, b: &Blow, o: usize, dir: Vector, e: f32, gives: f32, breaks: f32) {
        // (something large folds a sheet round itself: as flat as its face is)
        let ok = b.key[o];
        let face = if ok == NONE || !self.hook.hot[ok as usize].big { None } else { self.things[ok as usize / PARTS].as_ref().and_then(|t| Some((*ph.w.bodies.get(t.body)?.position() * t.parts.get(ok as usize % PARTS)?.at, t.parts[ok as usize % PARTS].half))) };
        let Some(t) = self.things[slot].as_mut() else { return };
        let Some(body) = ph.w.bodies.get(t.body) else { return };
        let p = &mut t.parts[k];
        let w = *body.position() * p.at;
        let (at, n) = (w.inverse_transform_point(b.p), w.rotation.inverse() * dir);
        let way = p.v[f::WAY];
        let sags = way == SAGS;
        let bends = way == DENTS || way == TEARS || way == SPLITS || (way == SQUASHES && p.v[f::BOUNCE] < 0.3);
        let seed = (self.count[0]).wrapping_mul(0x9e37_79b9) ^ slot as u32;
        let (mut r, deep);
        let mut core = [0.0f32; 2];
        let mut at = at;
        if bends {
            // a sheet's dent: the work of folding it round a hollow so deep
            let th = if p.v[f::THICK] > 0.0 { p.v[f::THICK] * 0.001 } else { 2.0 * p.half.x.min(p.half.y).min(p.half.z) };
            let d = (e / (6.0 * p.v[f::YIELD].max(0.01) * 1e6 * th.powf(1.5) * p.v[f::TOUGH].max(0.05))).powf(2.0 / 3.0);
            let big = p.half.x.max(p.half.y).max(p.half.z);
            let most = if plate(p.half) { big * 0.32 } else { p.half.x.min(p.half.y).min(p.half.z) * 0.45 };
            if d < 0.0012 || matches!(p.form, Form::Solid(_)) { return; }
            deep = d.min(most);
            r = (deep * 3.2 + 0.03).min(big * 1.1);
            if let (Some((q, h)), true) = (face, plate(p.half)) {
                let m = w.inverse() * q;
                let (u, v) = shell::axes(n);
                for (i, a) in [(0, u), (1, v)] {
                    let e = shell::reach(h, m.rotation).dot(a.abs());
                    let (own, x) = (p.half.dot(a.abs()), m.translation.dot(a));
                    let (lo, hi) = ((x - e).max(-own), (x + e).min(own));
                    if hi <= lo { continue; }
                    core[i] = ((hi - lo) * 0.42).max(0.01);
                    at += a * ((lo + hi) * 0.5 - at.dot(a));
                }
                r = 0.06 + deep * 1.4;
            }
        } else if way == CRACKS || way == CRUMBLES || way == SHATTERS || way == SPLINTERS || way == DICES || sags {
            if matches!(p.form, Form::Solid(_)) { return; }
            deep = 0.0;
            let q = ((e - gives) / (breaks - gives).max(1e-3)).clamp(0.0, 1.0);
            r = (0.03 + 0.55 * q.sqrt() * p.half.x.max(p.half.y).max(p.half.z)).min(1.1);
            // (a chip where a stone landed; blows in one place add up: three or four of a sledgehammer's open a block)
            p.wear = (p.wear + if e < gives { (e / breaks.max(1.0)).min(0.02) } else { 0.12 + 0.6 * q }.max(if ok != NONE && self.hook.hot[ok as usize].hard > 0.5 && face.is_none() { 0.45 * e / self.hook.hot[slot * PARTS + k].spot.max(1.0) } else { 0.0 })).min(1.0);
            if e < gives && !sags { r = (0.015 + 0.02 * (e / 10.0).powf(0.33)).min(0.1); }
            // (a windscreen gives where it is struck, and hangs)
            if sags && e > gives * 3.0 {
                let big = p.half.x.max(p.half.y);
                let d = (0.012 * (e / gives.max(1.0)).sqrt()).min(big * 0.35);
                match p.marks.iter_mut().find(|m| m.deep > 0.0) { Some(m) => m.deep = (m.deep + d * 0.6).min(big * 0.4), None => p.marks.push(Mark { at, n, r: (d * 3.0 + 0.12).min(big), deep: d, seed, core: [0.0; 2] }) }
            }
        } else { return; }
        // (a second blow at the same place deepens the first)
        let near = p.marks.iter().position(|m| (m.deep > 0.0) == (deep > 0.0) && (m.at - at).length() < (m.r * 0.4).max(0.02));
        let cap = p.half.x.max(p.half.y).max(p.half.z) * 0.4;
        match near {
            Some(i) => { let m = &mut p.marks[i]; m.deep = (m.deep.powf(1.5) + deep.powf(1.5)).powf(2.0 / 3.0).min(cap.max(m.deep)); m.r = if deep > 0.0 { m.r.max(r) } else { (m.r * 1.15 + r * 0.15).max(r).min(1.1) }; for i in 0..2 { m.core[i] = m.core[i].max(core[i]); } }
            None if p.marks.len() < 10 => p.marks.push(Mark { at, n, r, deep, seed, core }),
            None => { let i = seed as usize % 10; p.marks[i] = Mark { at, n, r, deep, seed, core }; }
        }
        t.dirty = true;
        self.heat(slot);
    }

    /// a part comes away, whole or in pieces, and what struck it goes on with the rest of its speed
    #[allow(clippy::too_many_arguments)]
    fn came(&mut self, ph: &mut Phys, slot: usize, k: usize, b: &Blow, o: usize, dir: Vector, lost: f32, broke: bool) {
        let Some(t) = self.things[slot].as_ref() else { return };
        let (kg, whole) = (t.parts[k].kg, t.age > 0 || t.parts.len() == 1);
        let tb = t.body;
        let on_floor = b.body[o].and_then(|h| ph.w.bodies.get(h)).is_none_or(|r| !r.is_dynamic());
        // (one blow a part, but one striker: what the parts before this one took from its speed is gone)
        let mut v = b.v;
        let ok = b.key[o];
        let car = ok != NONE && self.hook.hot[ok as usize].car;
        let mut lost = lost.min(b.e);
        if !on_floor && lost > 0.0 {
            let of = |h: Option<RigidBodyHandle>| h.and_then(|h| ph.w.bodies.get(h)).map_or(Vector::ZERO, |r| r.linvel());
            let now = (of(b.body[o]) - of(Some(tb))).dot(dir);
            if self.hook.hot[ok as usize % self.hook.hot.len()].big { v = now.clamp(0.0, b.v); }
            if 0.5 * b.mu * v * v < lost {
                // (nothing left to do it with: it stops here, and leaves its mark)
                if let Some(r) = b.body[o].and_then(|h| ph.w.bodies.get_mut(h)) { let m = r.mass(); let q = r.linvel() - dir * (v * b.mu / m); r.set_linvel(q, true); }
                let (g, br) = Self::limits(&self.things[slot].as_ref().unwrap().parts[k]);
                self.mark(ph, slot, k, b, o, dir, (0.5 * b.mu * v * v).min(br * 0.9), g, br);
                return;
            }
            // (what gave way dents the front it met: with what holding on took, and with its own weight got going)
            if car && lost > 150.0 {
                let e = (lost * 0.6).min(0.5 * b.mu * v * v - lost);
                self.cave(ph, ok as usize / PARTS, ok as usize % PARTS, b, o, e + 0.25 * kg.min(200.0) * v * v);
                lost += e;
            }
        }
        let left = (v * v - 2.0 * lost / b.mu).max(0.0).sqrt();
        let mut push = Vector::ZERO;
        if on_floor {
            // (it was let through the floor for this one step: put back, and most of the fall taken off it)
            if let Some(r) = ph.w.bodies.get_mut(tb).filter(|r| r.is_dynamic()) {
                let p = r.translation() + dir * (b.v * DT);
                r.set_translation(p, true);
                let v = r.linvel() + dir * (b.v * if broke { 1.12 } else { 0.4 });
                r.set_linvel(v, true);
            }
        } else if let Some(r) = b.body[o].and_then(|h| ph.w.bodies.get_mut(h)) {
            let m = r.mass();
            let shared = left * m / (m + kg);
            let fixed = ph.w.bodies.get(tb).is_none_or(|r| !r.is_dynamic());
            if let Some(r) = b.body[o].and_then(|h| ph.w.bodies.get_mut(h)) {
                let k = if fixed { 1.0 } else { b.mu / m };
                let v = r.linvel() - dir * ((v - shared).max(0.0) * k);
                r.set_linvel(v, true);
            }
            push = dir * shared;
        }
        let (hold, way) = { let p = &self.things[slot].as_ref().unwrap().parts[k]; (p.v[f::HOLD], p.v[f::WAY]) };
        let age = self.things[slot].as_ref().unwrap().age;
        // (what brings a post many times what lays it flat does not lean it: it snaps at its foot)
        if !broke && hold == HOLD_ROOT && !(self.hook.hot[slot * PARTS + k].post && b.e * 0.5 > SNAPS * self.things[slot].as_ref().unwrap().parts[k].v[f::HOLD_J]) {
            let (g, br, j) = { let p = &self.things[slot].as_ref().unwrap().parts[k]; let l = Self::limits(p); (l.0, l.1, p.v[f::HOLD_J]) };
            if way == CRACKS { self.mark(ph, slot, k, b, o, dir, (b.e * 0.5).min(br * 0.9), g, br); }
            // (a bumper is dented by as much as the post's foot stands)
            if car { self.dig(ph, ok as usize / PARTS, ok as usize % PARTS, b, o, j / 1.45 / 0.5); }
            self.fold(ph, slot, k, push, b.p);
            return;
        }
        if !broke && hold == HOLD_HINGE && age == 0 { self.swing(ph, slot, k, push, b.p); self.settle(ph, slot); return; }
        // (torn off its hinges)
        if let Some(j) = self.things[slot].as_mut().and_then(|t| t.hinge.take()) { ph.w.remove_impulse_joint(j); if let Some(r) = ph.w.bodies.get_mut(tb) { r.set_linvel(push, true); } self.heat(slot); return; }
        if broke && way == SPLITS {
            if let Some(r) = ph.w.bodies.get_mut(tb).filter(|r| !on_floor && r.is_dynamic()) { r.set_linvel(push, true); }
            let w = ph.w.bodies.get(tb).map_or(Pose::IDENTITY, |r| *r.position()) * self.things[slot].as_ref().unwrap().parts[k].at;
            self.tear(slot, k, w.inverse_transform_point(b.p), w.rotation.inverse() * dir);
            return;
        }
        if broke && !car && self.pierce(ph, slot, k, b, o, push) { self.settle(ph, slot); return; }
        if broke { self.smash(ph, slot, k, b, dir, push, on_floor); }
        else if !whole { self.detach(ph, slot, k, push, b.p, 1); }
        self.settle(ph, slot);
    }

    /// a part off its thing, as a thing of its own
    fn detach(&mut self, ph: &mut Phys, slot: usize, k: usize, push: Vector, p: Vector, age: u8) -> Option<usize> {
        let t = self.things[slot].as_mut()?;
        let r = ph.w.bodies.get(t.body)?;
        let at = *r.position() * t.parts[k].at;
        let v = r.velocity_at_point(at.translation);
        let w = r.angvel();
        let q = &mut t.parts[k];
        let mut part = Part { form: q.form.clone(), marks: std::mem::take(&mut q.marks), at: Pose::IDENTITY, ..*q };
        q.water = 0.0;
        q.gone = true;
        let col = std::mem::replace(&mut q.col, ColliderHandle::invalid());
        t.dirty = true;
        let (root, kind) = (t.root, t.kind);
        // (a tank whose lid has gone, or that has gone from under it)
        for i in 0..t.parts.len() { if part.on >> i & 1 == 1 && t.parts[i].water > 0.0 { t.parts[i].open = true; } }
        if part.water > 0.0 { part.open = true; }
        part.on = 0;
        ph.w.remove_collider(col);
        let kg = part.kg;
        self.hook.hot[slot * PARTS + k] = BLANK;
        let s = self.insert(ph, root, kind, age, at, vec![part])?;
        let b = ph.w.bodies.get_mut(self.things[s].as_ref()?.body)?;
        b.set_linvel(v, true);
        b.set_angvel(w, true);
        if push != Vector::ZERO { b.set_linvel(v + push * 0.6, true); b.apply_impulse_at_point(push * (0.4 * kg), p, true); }
        let spin = b.angvel();
        if spin.length() > 14.0 { b.set_angvel(spin * (14.0 / spin.length()), true); }
        Some(s)
    }
    /// several parts off a thing together, still nailed to one another
    fn island(&mut self, ph: &mut Phys, slot: usize, set: &[usize]) -> Option<usize> {
        let t = self.things[slot].as_mut()?;
        let r = ph.w.bodies.get(t.body)?;
        let (at, v, w) = (*r.position(), r.linvel(), r.angvel());
        let (root, kind) = (t.root, t.kind);
        t.dirty = true;
        let mut parts = Vec::with_capacity(set.len());
        for k in set {
            let q = &mut t.parts[*k];
            let mut part = Part { form: q.form.clone(), marks: std::mem::take(&mut q.marks), ..*q };
            q.gone = true;
            ph.w.remove_collider(std::mem::replace(&mut q.col, ColliderHandle::invalid()));
            part.on = 0;
            part.v[f::HOLD] = HOLD_LOOSE;
            self.hook.hot[slot * PARTS + k] = BLANK;
            parts.push(part);
        }
        let s = self.insert(ph, root, kind, 1, at, parts)?;
        let b = ph.w.bodies.get_mut(self.things[s].as_ref()?.body)?;
        b.set_linvel(v, true);
        b.set_angvel(w, true);
        Some(s)
    }
    /// what rested on parts that are gone comes away too; a thing with nothing left of it goes
    fn settle(&mut self, ph: &mut Phys, slot: usize) {
        let Some(t) = self.things[slot].as_ref() else { return };
        if t.age > 0 { return; }
        let n = t.parts.len();
        let mut off: Vec<bool> = t.parts.iter().map(|p| p.gone).collect();
        loop {
            let next = (0..n).find(|i| { let p = &t.parts[*i]; !off[*i] && p.on != 0 && p.v[f::HOLD] != HOLD_FIXED && p.v[f::HOLD] != HOLD_WELD && (0..n).filter(|k| *k < 64 && p.on >> k & 1 == 1 && off[*k]).count() as u32 * if p.v[f::WAY] == CRUMBLES { 1 } else { 2 } >= p.on.count_ones() });
            let Some(k) = next else { break };
            off[k] = true;
        }
        // (parts that touch are still nailed to one another, and come down as one; blocks are only mortar)
        let mid = ph.w.bodies.get(t.body).map_or(Vector::ZERO, |b| b.position().translation);
        let way = ph.w.bodies.get(t.body).map_or(Vector::ZERO, |b| *b.rotation() * t.rack).normalize_or(Vector::ZERO);
        let mut free: Vec<usize> = (0..n).filter(|i| off[*i] && !t.parts[*i].gone).collect();
        let mut sets: Vec<Vec<usize>> = vec![];
        while let Some(k) = free.pop() {
            let mut set = vec![k];
            let mut i = 0;
            while i < set.len() {
                let p = &t.parts[set[i]];
                let e = shell::reach(p.half, p.at.rotation);
                free.retain(|k| {
                    let q = &t.parts[*k];
                    let d = (q.at.translation - p.at.translation).abs() - e - shell::reach(q.half, q.at.rotation);
                    // (sheets stand by the frame they are nailed to, not by one another's edges)
                    let on = d.max_element() < 0.05 && !(p.half.min_element() < 0.02 && q.half.min_element() < 0.02) && ![p, q].iter().any(|p| matches!(p.v[f::WAY], w if w == CRUMBLES || w == SHATTERS || w == DICES) || p.water > 0.0 || matches!(p.form, Form::Solid(_)));
                    if on { set.push(*k); }
                    !on
                });
                i += 1;
            }
            sets.push(set);
        }
        for set in sets {
            let k = set[0];
            let Some(n) = (if set.len() == 1 { self.detach(ph, slot, k, Vector::ZERO, Vector::ZERO, 1) } else { self.island(ph, slot, &set) }) else { break };
            // (a sheet let go upright does not stay balanced on its edge)
            if let Some(b) = self.things[n].as_ref().and_then(|t| ph.w.bodies.get_mut(t.body)) {
                let turn = if k % 2 == 0 { 0.7 } else { -0.7 } / set.len() as f32;
                // (a wall of a frame that was pushed over falls flat: the way it leant, or outwards)
                let p = &self.things[n].as_ref().unwrap().parts[0];
                let flat = b.position().rotation * p.at.rotation * if p.half.x < p.half.z { Vector::X } else { Vector::Z };
                let out = b.center_of_mass() - mid;
                let flat = flat * if flat.dot(way).abs() > 0.4 { flat.dot(way) } else { flat.dot(out) }.signum();
                let over = if way == Vector::ZERO || p.half.y < 0.1 { Vector::ZERO } else { Vector::Y.cross(flat) * 1.8 };
                b.set_angvel(b.angvel() + *b.rotation() * Vector::new(turn, 0.0, turn * 0.8) + over, true);
            }
        }
        // (a cloth is let go at each corner whose pole has gone)
        if let Some(t) = self.things[slot].as_ref() {
            if let (Some(s), Some(Some(at))) = (t.soft, self.placed.get(t.root as usize).map(|p| p.as_ref().map(|p| p.at))) {
                if let Some((p, x, z)) = t.parts.iter().find_map(|p| if let Form::Of(Shape::Cloth(x, z, _, 0)) = p.form { Some((p, x, z)) } else { None }) {
                    // (a torn cloth numbers its points anew and part of it is a sheet of its own: a corner is found by where it was hung)
                    let w = at * p.at;
                    for (i, (x, z)) in [(-x, -z), (x, -z), (-x, z), (x, z)].into_iter().enumerate() {
                        if !t.parts.get(i).is_some_and(|q| q.gone) { continue; }
                        let corner = w.transform_point(Vector::new(x, 0.0, z));
                        for s in sheets(ph, s) {
                            let Some(b) = ph.w.soft_bodies.get_mut(s) else { continue };
                            while let Some(c) = b.particles().iter().position(|q| q.is_pinned() && (q.position() - corner).length() < 0.2) { b.set_particle_pinned(c, false); b.wake_up(); }
                        }
                    }
                }
            }
            if t.parts.iter().all(|p| p.gone) { self.remove(ph, slot); }
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn smash(&mut self, ph: &mut Phys, slot: usize, k: usize, b: &Blow, dir: Vector, push: Vector, on_floor: bool) {
        self.count[1] += 1;
        // (many blocks at once, a truck through a wall: the hardest hit go to pieces, the next in two or three, and the rest come
        // out whole, their mortar gone; never more pieces cut than the preset may keep)
        let full = self.fresh as f32 / self.caps.loose.max(1) as f32;
        if full > 0.6 && self.things[slot].as_ref().is_some_and(|t| t.age == 0 && t.parts.len() > 8 && t.parts[k].v[f::WAY] == CRUMBLES) {
            let mat = self.things[slot].as_ref().unwrap().parts[k].mat;
            let long = self.things[slot].as_ref().unwrap().parts[k].half.length();
            self.detach(ph, slot, k, push, b.p, 1);
            self.say(EV_DUST, b.p, [mat as f32, 0.5, dir.x, dir.y, dir.z, long, 0.0, 0.0]);
            return;
        }
        let Some(t) = self.things[slot].as_mut() else { return };
        let Some(r) = ph.w.bodies.get(t.body) else { return };
        let (w, age, root, kind) = (*r.position() * t.parts[k].at, t.age, t.root, t.kind);
        let v0 = r.velocity_at_point(w.translation);
        let spin = r.angvel();
        let p = &mut t.parts[k];
        p.gone = true;
        t.dirty = true;
        let col = std::mem::replace(&mut p.col, ColliderHandle::invalid());
        let (h, mat, vals, hue, nth, thick) = (p.half, p.mat, p.v, p.hue, p.nth, p.v[f::THICK] * 0.001);
        let form = p.form.clone();
        let (kg, solid) = (p.kg, p.solid);
        ph.w.remove_collider(col);
        self.hook.hot[slot * PARTS + k] = BLANK;
        let mut dice = Dice(self.count[0].wrapping_mul(2_654_435_761) ^ (slot as u32) << 8 ^ k as u32);
        let at = w.inverse_transform_point(b.p);
        // more pieces from a harder blow, fewer from a small thing
        let hard = (b.e / Self::limits(&t.parts[k]).1.max(0.1)).clamp(1.0, 8.0);
        let size = (h.length() / 0.25).clamp(0.45, 1.4);
        let n = ((self.caps.pieces as f32 * size * (0.55 + 0.15 * hard)) as usize).clamp(3, self.caps.pieces.max(3));
        let way = vals[f::WAY];
        let how = if way == SHATTERS { Cut::Shards } else if way == DICES { Cut::Crumbs } else if way == SPLINTERS { Cut::Splinters } else { Cut::Lumps };
        let n = if way == TEARS { 3 } else if way == CRACKS || way == BURSTS { (n / 2).max(3) } else if way == DICES { self.caps.pieces.max(6) } else { n };
        let n = if MATS[mat as usize].id == "coconut" { 3 } else { n };
        let n = if full > 0.3 { n.min(3) } else { n };
        let mut bits = match &form {
            Form::Solid(s) => shatter::cut(s, h, at, (n / 3).max(2), how, &mut dice),
            Form::Of(Shape::Cuboid(..)) if thick > 0.0 && !plate(h) => shatter::cut_box(h, thick.max(0.004), at, n, &mut dice),
            Form::Of(Shape::Cuboid(..)) => shatter::cut(&Solid::cuboid(h), h, at, n, how, &mut dice),
            Form::Of(Shape::Round(a, c, y)) if thick > 0.0 && *a > thick * 2.0 => shatter::cut_shell(*a, *c, *y, thick.max(0.0025), at, n, &mut dice),
            Form::Of(Shape::Round(a, c, y)) => shatter::cut(&Solid::round(*a, *c, *y, 12), h, at, n, how, &mut dice),
            Form::Of(Shape::Stone(x, y, z)) => shatter::cut(&rock(Vector::new(*x, *y, *z), 7), h, at, n, how, &mut dice),
            _ => shatter::cut(&Solid::round(h.x * 0.75, h.x * 0.75, h.x * 0.8, 10), h, at, n.min(5), how, &mut dice),
        };
        // (the biggest first: past the cap the smallest are dust)
        let mut sized: Vec<(f32, Vector, Solid)> = bits.drain(..).map(|s| { let (v, c) = s.weigh(); (v, c, s) }).filter(|s| s.0 > 0.0).collect();
        sized.sort_by(|a, b| b.0.total_cmp(&a.0));
        let all: f32 = sized.iter().map(|s| s.0).sum::<f32>().max(1e-9);
        // (a filled thing's weight was mostly what was in it)
        let fill = KINDS.get(kind as usize).map(|k| k.fill).filter(|f| f.1 > 0.0 && (way == BURSTS || way == CRACKS) && nth <= 1);
        let kg = if fill.is_some() { solid * vals[f::DENSITY] } else { kg };
        let mut dust = 0.0;
        let normal = if on_floor { dir } else { Vector::ZERO };
        for (i, (v, c, mut s)) in sized.into_iter().enumerate() {
            if i >= self.caps.pieces || v < CRUMB { dust += v; continue; }
            for q in s.f.iter_mut().flat_map(|f| f.p.iter_mut()) { *q -= c; }
            let half = volumes(&Form::Solid(Box::new(s.clone())), 0.0).2;
            let vol = v;
            let piece = Part { form: Form::Solid(Box::new(s)), nth, mat, at: Pose::IDENTITY, on: 0, hue, v: vals, kg: (kg * v / all).max(0.0005), solid: vol, outer: vol, half, col: ColliderHandle::invalid(), gone: false, wear: 0.0, marks: vec![], water: 0.0, open: false, split: None };
            self.make_room(ph);
            let Some(s) = self.insert(ph, root, kind, (age + 1).max(2), Pose::from_parts(w.transform_point(c), w.rotation), vec![piece]) else { continue };
            self.count[2] += 1;
            self.fresh += 1;
            let away = (w.transform_point(c) - b.p).normalize_or(dir);
            let near = (-(w.transform_point(c) - b.p).length() / 0.6).exp();
            let burst = 0.25 + 0.22 * b.v.min(9.0) * (0.35 + 0.65 * near);
            let mut v = v0 + spin.cross(w.transform_point(c) - w.translation) * 0.3 + push * (0.25 + 0.75 * near) * (0.75 + 0.5 * dice.f());
            // (along the floor, more than up from it)
            v += (away - normal * (away.dot(normal) * 0.6)) * burst * (0.5 + 0.8 * dice.f());
            if let Some(b) = ph.w.bodies.get_mut(self.things[s].as_ref().unwrap().body) {
                b.set_linvel(v, true);
                b.set_angvel(Vector::new(dice.s(), dice.s(), dice.s()) * (3.0 + burst.min(3.0) * 1.3) + spin * 0.4, true);
            }
        }
        let amount = match way { w if w == CRUMBLES => 0.9, w if w == SPLINTERS => 0.35, w if w == SHATTERS => 0.3, _ => 0.4 } * (solid / 0.01).powf(0.33).clamp(0.12, 1.6) + (dust / 0.001).min(0.4);
        self.say(EV_DUST, b.p, [mat as f32, amount, dir.x, dir.y, dir.z, h.length(), 0.0, 0.0]);
        // (a toughened pane goes all over at once)
        if way == DICES { for _ in 0..7 { let q = w.transform_point(Vector::new(dice.s() * h.x, dice.s() * h.y, dice.s() * h.z) * 0.9); self.say(EV_DUST, q, [mat as f32, 0.7, push.x * 0.4, 0.0, push.z * 0.4, 0.45, 0.0, 0.0]); } }
        if let Some((m, l)) = fill { self.spill(ph.time, b.p, by_id(m), l); }
        if self.things[slot].as_ref().is_some_and(|t| t.age > 0 && t.parts.iter().all(|p| p.gone)) { self.remove(ph, slot); }
    }
    /// so many litres more on the ground there: into the puddle that is there, or a new one
    fn wetten(&mut self, p: Vector, mat: usize, litres: f32) {
        let wide = |l: f32| 0.28 * l.powf(0.39);
        if let Some(q) = self.hook.puddles.iter_mut().find(|q| q.mat as usize == mat && (q.x - p.x).hypot(q.z - p.z) < q.full.max(0.5)) { q.l += litres; q.full = wide(q.l); return; }
        if self.hook.puddles.len() >= 8 { self.hook.puddles.remove(0); }
        self.hook.puddles.push(Puddle { x: p.x, z: p.z, r: 0.1, full: wide(litres), mat: mat as u8, l: litres });
    }
    /// what is split, or on its side with its lid off, runs out
    fn pour(&mut self, ph: &mut Phys, slot: usize) {
        let Some(t) = self.things[slot].as_mut() else { return };
        let Some(k) = t.parts.iter().position(|p| !p.gone && p.water > 0.0 && (p.split.is_some() || p.open)) else { return };
        let Some(b) = ph.w.bodies.get(t.body) else { return };
        let p = &mut t.parts[k];
        let w = *b.position() * p.at;
        let up = w.rotation * Vector::Y;
        // (out of the split, or over the rim on its lower side)
        let from = match p.split { Some(c) => c, None if up.y < 0.8 => { let d = w.rotation.inverse() * Vector::new(0.0, -1.0, 0.0); Vector::new(d.x, 0.0, d.z).normalize_or(Vector::X) * p.half.x * 0.8 + Vector::new(0.0, p.half.y, 0.0) } None => return };
        let at = w.transform_point(from);
        let out = (w.rotation * Vector::new(from.x, 0.0, from.z)).normalize_or(Vector::Y);
        let full = KINDS.get(t.kind as usize).map_or(("water", 1.0), |k| k.fill);
        let rate = (full.1 / 2.6).max(4.0) * (0.35 + 0.65 * (p.water / full.1.max(1.0)).min(1.0));
        let l = (rate * DT).min(p.water);
        p.water -= l;
        p.kg = (p.kg - l).max(p.solid * p.v[f::DENSITY]);
        t.poured += l;
        // (a twentieth of a second's worth at a time)
        if t.poured < rate * 0.05 && p.water > 0.0 { return; }
        let l = std::mem::take(&mut t.poured);
        let (kg, col, vel) = (p.kg, p.col, b.velocity_at_point(at) + out * 1.6);
        if let Some(c) = ph.w.colliders.get_mut(col) { c.set_mass(kg); }
        let m = by_id(full.0);
        self.say(EV_POUR, at, [l, vel.x, vel.y, vel.z, m as f32, 0.0, 0.0, 0.0]);
        self.wetten(at + Vector::new(vel.x, 0.0, vel.z) * (at.y.max(0.0) / 4.905).sqrt(), m, l);
        if ph.time - self.heard[heard::WATER].0 > 0.28 { self.sound(ph.time, at, heard::WATER, 0.25, false, 0.9); }
    }
    /// a tank or a can torn: one split, its shell whole, and it begins to run out
    fn tear(&mut self, slot: usize, k: usize, at: Vector, n: Vector) {
        self.count[1] += 1;
        let seed = self.count[0].wrapping_mul(0x9e37_79b9);
        let Some(t) = self.things[slot].as_mut() else { return };
        let p = &mut t.parts[k];
        p.split = Some(at);
        p.wear = 1.0;
        let m = p.half.x.min(p.half.y).min(p.half.z);
        p.marks.push(Mark { at, n, r: m * 0.9, deep: m * 0.3, seed, core: [0.0; 2] });
        // (core[1] over nothing deep: a tear, so long)
        p.marks.push(Mark { at, n, r: 0.012, deep: 0.0, seed, core: [0.0, p.half.y * 0.55] });
        t.dirty = true;
        self.heat(slot);
    }
    /// a wheel over something soft: flat, or a stain
    fn flatten(&mut self, ph: &mut Phys, slot: usize, k: usize, b: &Blow) {
        self.count[1] += 1;
        let Some(t) = self.things[slot].as_mut() else { return };
        let p = &mut t.parts[k];
        let id = MATS[p.mat as usize].id;
        let l = p.solid * 1000.0;
        if matches!(id, "tomato" | "produce") {
            let (mat, at) = (p.mat as usize, ph.w.bodies.get(t.body).map_or(b.p, |r| r.translation()));
            self.wetten(at, mat, l * if id == "tomato" { 0.6 } else { 0.25 });
            self.say(EV_DUST, b.p, [mat as f32, 0.5, 0.0, 0.0, 0.0, 0.1, 0.0, 0.0]);
            if id == "tomato" { self.remove(ph, slot); return; }
        }
        let Some(t) = self.things[slot].as_mut() else { return };
        let p = &mut t.parts[k];
        // (across whichever way is up now)
        let r = ph.w.bodies.get(t.body).map_or(Rotation::IDENTITY, |r| *r.rotation()) * p.at.rotation;
        let up = r.inverse() * Vector::Y;
        let a = up.abs();
        let mut h = [p.half.x * 1.2, p.half.y * 1.2, p.half.z * 1.2];
        let i = if a.x > a.y && a.x > a.z { 0 } else if a.y > a.z { 1 } else { 2 };
        let was = h[i] / 1.2;
        h[i] = (was * 0.1).max(0.004);
        p.half = Vector::new(h[0], h[1], h[2]);
        p.form = Form::Of(Shape::Cuboid(h[0], h[1], h[2]));
        p.marks.clear();
        // (creased all over, not a clean board)
        for q in [[-0.5f32, 0.3], [0.4, -0.45], [0.1, 0.6]] {
            let mut at = [0.0f32; 3];
            at[(i + 1) % 3] = q[0] * h[(i + 1) % 3];
            at[(i + 2) % 3] = q[1] * h[(i + 2) % 3];
            let mut n = [0.0f32; 3];
            n[i] = 1.0;
            p.marks.push(Mark { at: Vector::new(at[0], at[1], at[2]), n: Vector::new(n[0], n[1], n[2]), r: was * 0.8, deep: h[i] * 1.6, seed: self.count[0].wrapping_mul(77).wrapping_add(q[0].to_bits()), core: [0.0; 2] });
        }
        p.wear = 1.0;
        let (col, at) = (p.col, p.at);
        t.dirty = true;
        if let Some(c) = ph.w.colliders.get_mut(col) { c.set_shape(SharedShape::cuboid(h[0], h[1], h[2])); c.set_position_wrt_parent(at); }
        if let Some(r) = ph.w.bodies.get_mut(t.body) { let p = r.translation(); r.set_translation(p - Vector::new(0.0, was - h[i], 0.0), true); r.set_linvel(Vector::ZERO, true); r.set_angvel(Vector::ZERO, true); }
        self.heat(slot);
    }
    /// a latched leaf let go: it swings on the side nearest what it hangs from, and the leaf it was latched to with it
    fn swing(&mut self, ph: &mut Phys, slot: usize, k: usize, push: Vector, at: Vector) {
        let Some(t) = self.things[slot].as_ref() else { return };
        let edge = |p: &Part, s: f32| p.at.transform_point(Vector::new(p.half.x * s, 0.0, 0.0));
        let p = &t.parts[k];
        let post = (0..t.parts.len()).find(|i| p.on >> i & 1 == 1).map_or(Vector::ZERO, |i| t.parts[i].at.translation);
        let flat = |v: Vector| Vector::new(v.x, 0.0, v.z).length();
        let near = |p: &Part, post: Vector| if flat(edge(p, 1.0) - post) < flat(edge(p, -1.0) - post) { 1.0f32 } else { -1.0 };
        let s = near(p, post);
        let free = edge(p, -s);
        let (host, local, hung) = (t.body, p.at, Vector::new(p.half.x * s, 0.0, 0.0));
        let mate = (0..t.parts.len()).find(|i| *i != k && !t.parts[*i].gone && t.parts[*i].v[f::HOLD] == HOLD_HINGE && [1.0f32, -1.0].iter().any(|s| flat(edge(&t.parts[*i], *s) - free) < 0.15));
        let Some(n) = self.detach(ph, slot, k, Vector::ZERO, Vector::ZERO, 1) else { return };
        let body = self.things[n].as_ref().unwrap().body;
        // (where it hangs in the host's axes; both frames turned as the leaf is)
        let j = GenericJointBuilder::new(JointAxesMask::LOCKED_REVOLUTE_AXES).local_frame1(local * Pose::from_parts(hung, Rotation::from_rotation_z(std::f32::consts::FRAC_PI_2))).local_frame2(Pose::from_parts(hung, Rotation::from_rotation_z(std::f32::consts::FRAC_PI_2)))
            .limits(JointAxis::AngX, [-1.9, 1.9]).contacts_enabled(false).build();
        let j = ph.w.insert_impulse_joint(host, body, j);
        self.things[n].as_mut().unwrap().hinge = Some(j);
        if let Some(b) = ph.w.bodies.get_mut(body) {
            b.set_angular_damping(0.9);
            if push != Vector::ZERO {
                let foot = b.position().transform_point(hung);
                let r = at - foot;
                let w = (r.x * push.z - r.z * push.x) / (r.x * r.x + r.z * r.z).max(0.05);
                let w = Vector::new(0.0, (-w).clamp(-16.0, 16.0), 0.0);
                b.set_angvel(w, true);
                b.set_linvel(w.cross(b.center_of_mass() - foot), true);
            }
        }
        self.heat(n);
        if let Some(i) = mate { self.swing(ph, slot, i, push * 0.7, at); }
    }
    /// a hole knocked in a sheet, a board or a pane: what is round it stays where it was fixed
    fn pierce(&mut self, ph: &mut Phys, slot: usize, k: usize, b: &Blow, o: usize, push: Vector) -> bool {
        let ok = b.key[o];
        let wide = if ok == NONE { 0.1 } else { self.things[ok as usize / PARTS].as_ref().and_then(|t| t.parts.get(ok as usize % PARTS)).map_or(0.1, |p| { let mut h = [p.half.x, p.half.y, p.half.z]; h.sort_unstable_by(f32::total_cmp); h[1] }) };
        let Some(t) = self.things[slot].as_ref() else { return false };
        let p = &t.parts[k];
        if !matches!(p.form, Form::Of(Shape::Cuboid(..))) || !plate(p.half) || t.age > 0 || p.v[f::HOLD] == HOLD_LOOSE || t.parts.len() + 14 > PARTS { return false; }
        let glass = p.v[f::WAY] == SHATTERS;
        if !glass && p.v[f::WAY] != SPLINTERS { return false; }
        let Some(r) = ph.w.bodies.get(t.body) else { return false };
        let w = *r.position() * p.at;
        let (h, at, root, kind, v) = (p.half, w.inverse_transform_point(b.p), t.root, t.kind, p.v);
        let (form0, marks) = (Part { form: Form::Of(Shape::Cuboid(h.x, h.y, h.z)), marks: vec![], ..*p }, p.marks.iter().filter(|m| m.deep <= 0.0).count());
        let _ = marks;
        let mut dice = Dice(self.count[0].wrapping_mul(2_654_435_761) ^ (slot as u32) << 8 ^ k as u32);
        // (glass falls out in long blades and leaves points in the frame; a board has a hole torn in it)
        let hard = (b.e / 60.0).clamp(0.0, 1.0);
        let (stay, out) = if glass { shatter::star(h, at, 13, &mut dice, |k, edge, d| (edge * if k % 2 == 0 { 0.82 + 0.13 * hard + 0.1 * d.f() } else { 0.45 + 0.35 * hard + 0.22 * d.f() }).max(wide * 1.3)) }
            else { shatter::star(h, at, 8, &mut dice, |_, _, d| wide * 1.15 + 0.02 + 0.07 * d.f()) };
        self.count[1] += 1;
        let t = self.things[slot].as_mut().unwrap();
        let q = &mut t.parts[k];
        q.gone = true;
        t.dirty = true;
        let col = std::mem::replace(&mut q.col, ColliderHandle::invalid());
        let body = t.body;
        ph.w.remove_collider(col);
        let all = 8.0 * h.x * h.y * h.z;
        for s in stay {
            let (vol, _) = s.weigh();
            if vol < CRUMB * 0.5 { continue; }
            let half = volumes(&Form::Solid(Box::new(s.clone())), 0.0).2;
            let share = vol / all;
            let mut v = v;
            if glass { v[f::HOLD_J] = 5.0; } else { v[f::HOLD_J] = (v[f::HOLD_J] * share.max(0.15)).max(60.0); }
            if v[f::HOLD] == HOLD_NAIL { v[f::HOLD] = HOLD_UNTIL; }
            let mut p = Part { form: Form::Solid(Box::new(s)), marks: vec![], v, kg: form0.kg * share, solid: vol, outer: vol, half, col: ColliderHandle::invalid(), gone: false, wear: 0.0, ..form0 };
            let t = self.things[slot].as_mut().unwrap();
            let key = slot * PARTS + t.parts.len();
            let Some(c) = collider(&p.form) else { continue };
            p.col = ph.w.insert_collider(c.position(p.at).mass(p.kg).friction(p.v[f::DRY]).collision_groups(groups(G_DEBRIS, G_ALL)).active_hooks(ActiveHooks::MODIFY_SOLVER_CONTACTS).user_data(MINE | mat_bits(p.mat as usize) | key as u128), Some(body));
            t.parts.push(p);
        }
        for s in out { self.piece(ph, s, &form0, form0.kg / all, (root, kind, 2), w, b, push, Vector::ZERO, &mut dice); }
        let mat = form0.mat;
        self.say(EV_DUST, b.p, [mat as f32, 0.2, push.x, push.y, push.z, wide * 2.0, 0.0, 0.0]);
        self.heat(slot);
        true
    }
    /// one piece of a part on its way: `kg` a cubic metre of it
    #[allow(clippy::too_many_arguments)]
    fn piece(&mut self, ph: &mut Phys, mut s: Solid, of: &Part, kg: f32, (root, kind, age): (u32, u16, u8), w: Pose, b: &Blow, push: Vector, base: Vector, dice: &mut Dice) {
        let (vol, c) = s.weigh();
        if vol < CRUMB { return; }
        for q in s.f.iter_mut().flat_map(|f| f.p.iter_mut()) { *q -= c; }
        let half = volumes(&Form::Solid(Box::new(s.clone())), 0.0).2;
        let part = Part { form: Form::Solid(Box::new(s)), at: Pose::IDENTITY, on: 0, kg: (kg * vol).max(0.0005), solid: vol, outer: vol, half, col: ColliderHandle::invalid(), gone: false, wear: 0.0, marks: vec![], water: 0.0, open: false, split: None, ..*of };
        self.make_room(ph);
        let at = w.transform_point(c);
        let Some(s) = self.insert(ph, root, kind, age, Pose::from_parts(at, w.rotation), vec![part]) else { return };
        self.count[2] += 1;
        let away = (at - b.p).normalize_or(Vector::Y);
        let near = (-(at - b.p).length() / 0.4).exp();
        if let Some(r) = ph.w.bodies.get_mut(self.things[s].as_ref().unwrap().body) {
            r.set_linvel(base + push * (0.1 + 0.5 * near) * (0.6 + 0.6 * dice.f()) + away * (0.3 + 0.6 * dice.f()), true);
            r.set_angvel(Vector::new(dice.s(), dice.s(), dice.s()) * 4.0, true);
        }
    }
    /// the preset's number of loose pieces kept to: the ones that have lain longest go
    fn make_room(&mut self, ph: &mut Phys) {
        while self.things.iter().flatten().filter(|t| t.age > 1).count() >= self.caps.loose { let Some(k) = self.oldest() else { return }; self.remove(ph, k); }
    }
    fn spill(&mut self, now: f64, p: Vector, mat: usize, litres: f32) {
        // (a little stands 4 mm deep; a lot runs off and soaks away, and leaves some 3 m of it for 500 litres)
        let r = 0.28 * litres.powf(0.39);
        self.wetten(p, mat, litres);
        self.say(EV_SPLASH, p, [(litres / 60.0).clamp(0.3, 1.0), r.min(1.5), mat as f32, 0.0, 0.0, 0.0, 0.0, 0.0]);
        self.sound(now, p, 19, 0.8, litres > 60.0, 1.0);
    }

    // ---- each step
    pub fn step(&mut self, ph: &mut Phys) {
        self.hook.wet = self.rain * self.rain_felt;
        for p in &mut self.hook.puddles { p.r += (p.full - p.r) * (1.0 - (-DT * 1.6f32).exp()); }
        self.pull(ph);
        self.float(ph);
        self.crush(ph);
        self.feet(ph);
        self.going.clear();
        for (k, t) in self.things.iter().enumerate() {
            let Some(t) = t.as_ref().filter(|t| t.car) else { continue };
            let v = ph.w.bodies.get(t.body).map_or(Vector::ZERO, |b| b.linvel());
            if v.length_squared() > 1.0 { self.going.push((k, v)); }
        }
        for f in &self.hook.firm { f.store(0, Ordering::Relaxed); }
        ph.step_hooked(&self.hook);
        std::mem::swap(&mut self.spare_blows, &mut *self.hook.blows.lock().unwrap());
        std::mem::swap(&mut self.spare_slides, &mut *self.hook.slides.lock().unwrap());
        let mut blows = std::mem::take(&mut self.spare_blows);
        blows.sort_unstable_by(|a, b| b.e.total_cmp(&a.e));
        // (rubble in front of a vehicle takes from it what its own weight can, once: between the bumper and what still stands
        // the solver would lock it solid)
        for i in 0..self.going.len() {
            let (k, was) = self.going[i];
            if self.hook.firm[k / 64].load(Ordering::Relaxed) >> (k % 64) & 1 == 1 { continue; }
            let Some(b) = self.things[k].as_ref().and_then(|t| ph.w.bodies.get_mut(t.body)) else { continue };
            let met: f32 = blows.iter().map(|q| { let s = if q.key[0] != NONE && q.key[0] as usize / PARTS == k { 1 } else if q.key[1] != NONE && q.key[1] as usize / PARTS == k { 0 } else { return 0.0 }; if q.key[s] == NONE || q.crush { 0.0 } else { self.hook.hot[q.key[s] as usize].kg.min(60.0) * q.v } }).sum();
            let (now, may) = (b.linvel(), met / b.mass().max(1.0) + 0.045);
            let (a, c) = ((was.x * was.x + was.z * was.z).sqrt(), (now.x * now.x + now.z * now.z).sqrt());
            if a - c > may && a > 0.1 { let g = (a - may) / a; b.set_linvel(Vector::new(was.x * g, now.y, was.z * g), true); }
        }
        self.fresh = 0;
        for b in &blows { self.blow(ph, b); }
        blows.clear();
        self.spare_blows = blows;
        let mut slides = std::mem::take(&mut self.spare_slides);
        for s in &slides { self.slide(ph, s); }
        slides.clear();
        self.spare_slides = slides;
        for k in 0..SLOTS {
            if self.things[k].as_ref().is_some_and(|t| t.age < 2 && t.parts.iter().any(|p| p.water > 0.0 && (p.split.is_some() || p.open))) { self.pour(ph, k); }
            let Some(t) = self.things[k].as_mut() else { continue };
            if t.life.is_finite() {
                t.life -= DT;
                if t.life <= 0.0 { self.remove(ph, k); continue; }
            }
            if t.slick && t.brake.is_finite() { t.brake -= DT; if t.brake <= 0.0 { t.slick = false; if t.kind == RAM + 6 { if let Some(b) = ph.w.bodies.get_mut(t.body) { b.set_angular_damping(0.5); let f = *b.rotation() * Vector::X; b.set_angvel(b.angvel() + f * 0.9, true); } } self.heat(k); } }
        }
    }
    /// dragged or rolled along: a short sound every so far
    fn slide(&mut self, ph: &Phys, s: &Slide) {
        let slot = s.key as usize / PARTS;
        let Some(t) = self.things[slot].as_mut() else { return };
        if t.slick || t.age > 1 { return; }
        t.slid += s.speed * DT;
        if t.slid < 0.16 + 0.05 * s.speed { return; }
        t.slid = 0.0;
        let Some(p) = t.parts.get(s.key as usize % PARTS) else { return };
        let (set, pitch, kg, hard) = (p.v[f::SOUND] as usize, p.v[f::PITCH], p.kg, self.hook.mats[s.other as usize].hard);
        let now = ph.time;
        self.scraped.retain(|t| now - *t < 0.25);
        // (no recording of these dragged: a clang every hand's breadth is worse than none)
        if set == 0 || matches!(set, heard::CERAMIC..=heard::CONTAINER | heard::GLASS | heard::PLASTIC | heard::FULL | heard::FLESH | heard::VEHICLE) || self.scraped.len() >= self.caps.scrapes { return; }
        self.scraped.push(now);
        let loud = 0.4 * (0.05 + 0.05 * s.speed).min(0.3) * (kg / 5.0).powf(0.2).clamp(0.5, 1.6) * (0.4 + 0.6 * hard);
        self.say(EV_SOUND, s.p, [set as f32, loud, 0.0, (pitch * Self::pitch(set, kg) * (0.9 + 0.05 * s.speed.min(4.0))).clamp(0.4, 2.4), 1.0, 0.0, 0.0, 0.0]);
    }
    fn pull(&mut self, ph: &mut Phys) {
        let Some(g) = self.grab else { return };
        let Some(t) = self.things[g.slot].as_ref().filter(|t| t.serial == g.serial) else { self.grab = None; return };
        let Some(b) = ph.w.bodies.get_mut(t.body).filter(|b| b.is_dynamic()) else { return };
        let p = b.position().transform_point(g.local);
        let m = b.mass();
        let mut a = (g.to - p) * (m * 90.0) - b.velocity_at_point(p) * (m * 14.0);
        a.y += m * 9.81;
        let l = a.length();
        if l > g.force { a *= g.force / l; }
        b.reset_forces(true);
        b.reset_torques(true);
        b.add_force_at_point(a, p, true);
    }
    pub fn grab(&mut self, ph: &mut Phys, slot: usize, p: Vector, force: f32) -> bool {
        self.drop_it(ph);
        let Some(t) = self.things.get(slot).and_then(|t| t.as_ref()) else { return false };
        let Some(b) = ph.w.bodies.get(t.body).filter(|b| b.is_dynamic()) else { return false };
        self.grab = Some(Grab { slot, serial: t.serial, local: b.position().inverse_transform_point(p), to: p, force });
        true
    }
    pub fn drag(&mut self, to: Vector) { if let Some(g) = self.grab.as_mut() { g.to = to; } }
    pub fn drop_it(&mut self, ph: &mut Phys) {
        if let Some(g) = self.grab.take() { if let Some(b) = self.things[g.slot].as_ref().and_then(|t| ph.w.bodies.get_mut(t.body)) { b.reset_forces(true); b.reset_torques(true); } }
    }
    /// what is in the tank is held up by the water it pushes aside
    fn float(&mut self, ph: &mut Phys) {
        let Some(w) = self.tank else { return };
        for k in 0..SLOTS {
            let Some(t) = self.things[k].as_ref() else { continue };
            let Some(b) = ph.w.bodies.get(t.body).filter(|b| b.is_dynamic()) else { continue };
            let c = b.translation();
            if c.x < w.min.x - 1.5 || c.x > w.max.x + 1.5 || c.z < w.min.z - 1.5 || c.z > w.max.z + 1.5 || c.y > w.max.y + 2.0 { continue; }
            if self.grab.is_none_or(|g| g.slot != k) { let b = ph.w.bodies.get_mut(t.body).unwrap(); b.reset_forces(false); b.reset_torques(false); }
            let b = ph.w.bodies.get(t.body).unwrap();
            let pose = *b.position();
            let mut push = std::mem::take(&mut self.spare_push);
            push.clear();
            let (mut under, mut vol) = (0.0, 0.0);
            for p in t.parts.iter().filter(|p| !p.gone) {
                let hollow = p.v[f::THICK] > 0.0 && !plate(p.half);
                let v = if hollow { p.outer } else { p.solid };
                vol += v;
                for i in 0..9 {
                    let s = if i == 8 { [0.0f32; 3] } else { [if i & 1 > 0 { 0.6 } else { -0.6 }, if i & 2 > 0 { 0.6 } else { -0.6 }, if i & 4 > 0 { 0.6 } else { -0.6 }] };
                    let q = (pose * p.at).transform_point(Vector::new(p.half.x * s[0], p.half.y * s[1], p.half.z * s[2]));
                    if q.x < w.min.x || q.x > w.max.x || q.z < w.min.z || q.z > w.max.z { continue; }
                    let deep = ((w.max.y - q.y) / (0.35 * p.half.y.min(p.half.x).min(p.half.z).max(0.02)) + 0.5).clamp(0.0, 1.0);
                    if deep <= 0.0 { continue; }
                    let part = v * deep / 9.0;
                    under += part;
                    let vel = b.velocity_at_point(q);
                    // (and it drags: by the face it shows, some; by the water it carries with it, more the faster)
                    let area = v.powf(0.6667) / 9.0 * deep;
                    let drag = vel * -(1000.0 * 0.6 * area * vel.length() + 1000.0 * part * 1.6);
                    let lim = b.mass() / 9.0 * vel.length() / DT * 0.2;
                    let drag = if drag.length() > lim { drag * (lim / drag.length().max(1e-6)) } else { drag };
                    push.push((Vector::new(0.0, 1000.0 * 9.81 * part, 0.0) + drag, q));
                }
            }
            let (v, body, was) = (b.linvel(), t.body, t.wet);
            let b = ph.w.bodies.get_mut(body).unwrap();
            for q in &push { b.add_force_at_point(q.0, q.1, true); }
            self.spare_push = push;
            let wet = under > 0.02 * vol;
            self.things[k].as_mut().unwrap().wet = wet;
            if wet && !was && v.y < -0.4 {
                let hard = ((vol * 1000.0 * v.y * v.y).max(1e-3).log10() / 3.5).clamp(0.05, 1.0);
                let p = Vector::new(c.x, w.max.y, c.z);
                self.say(EV_SPLASH, p, [hard, vol.powf(0.333).min(1.5), by_id("water") as f32, 0.0, 0.0, 0.0, 0.0, 0.0]);
                self.sound(ph.time, p, 19, 0.15 + 0.8 * hard, hard > 0.62, (0.02 / vol.max(1e-5)).powf(0.06).clamp(0.7, 1.5));
            }
        }
    }
    /// someone's foot on a material: heard as it is
    pub fn foot(&mut self, now: f64, p: Vector, m: usize, run: bool) {
        let g = |k: usize| self.book.mat(m, k).0;
        let (set, pitch, l, hard) = (g(f::SOUND) as usize, g(f::PITCH), g(f::LOUD), g(f::HARD));
        self.sound(now, p, set, l * if run { 0.34 } else { 0.2 } * (0.6 + 0.4 * hard), run && hard > 0.7, pitch * if run { 1.0 } else { 1.08 });
    }
}
