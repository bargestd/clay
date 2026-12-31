//! What bends as one: steel parts welded together (a container, a booth, a tank's stand, a guard rail), a vehicle's body, and
//! a frame nailed together (a kiosk), which leans. A weld is as strong as the sheet beside it, so such a thing does not come
//! apart at its corners: it folds.
//!
//! A crush has two sides, and both are pushed by the same force: the softer goes in the further. Each takes 1.5 x its
//! stiffness x the square root of its depth to go on, so the two depths keep one ratio (the square of the stiffnesses' the
//! other way round) and the pair is worked as one spring. What it takes is taken from the speed they meet at, as equal and
//! opposite pushes, so how deep each goes and how far each is shoved come out of the weights and the speed; nothing is
//! chosen by hand. A sheet's stiffness is that of folding it (6 x yield x thickness^1.5), a vehicle's is measured: a saloon's
//! front goes in some 55 cm into a rigid wall at 56 km/h (docs/research/physics-properties 07, 08).
//!
//! The hollow is one shape in the thing's own axes that every part of it is moved by, so its seams stay shut: flat where
//! the striker's face was, sloping out round it, held back by the rails and posts until it is deep enough to fold those
//! too, and dying away into the thing as its sides and roof crumple.
//!
//! Cost: nothing until one is struck; then a few operations a step for the tenth of a second it lasts, and its triangles
//! made again while it does. At most MOST hollows a thing.
use super::table::*;
use super::{f, Blow, Mark, Matter, Part, NONE, PARTS};
use crate::world::{Phys, DT};
use rapier3d::prelude::*;

const MOST: usize = 8;
/// J a metre^1.5 a nailed frame takes to lean where a bumper pushes it, how far its top goes before its nails let go (m), and
/// how much of that its foot goes (it stands on blocks) and a bumper does
const LEANS: f32 = 66_000.0;
pub const LEANT: f32 = 0.6;
pub const FOOT: f32 = 0.27;
const PUSHED: f32 = 0.54;
/// a vehicle's front is not marked by less than this (m/s: 7 km/h)
pub const BUMPER: f32 = 1.9;

/// the box round the welded parts: its middle and half its size, in the thing's axes
#[derive(Clone, Copy)]
pub struct Shell { pub mid: Vector, pub half: Vector }
/// one side of a crush: whose (NOBODY: nothing of ours, or nothing that bends), its body, the hollow it is getting, how stiff
/// it is, its share of the way, how deep it was, how deep it may go, how fast it went before, and the point that leads
#[derive(Clone, Copy)]
struct Side { slot: usize, serial: u32, part: usize, body: Option<RigidBodyHandle>, nth: usize, stiff: f32, share: f32, from: f32, most: f32, was: Vector, lead: Vector }
const NOBODY: usize = usize::MAX;
/// two things on their way into one another: the way into the first, how far they have gone, how long they have been at it
/// `gave`: Ns between them so far
pub struct Crush { side: [Side; 2], n: Vector, stiff: f32, x: f32, from: f32, t: f32, gave: f32 }

pub fn reach(h: Vector, r: Rotation) -> Vector { let (x, y, z) = (r * Vector::new(h.x, 0.0, 0.0), r * Vector::new(0.0, h.y, 0.0), r * Vector::new(0.0, 0.0, h.z)); x.abs() + y.abs() + z.abs() }
/// across and up a face that looks along n
pub fn axes(n: Vector) -> (Vector, Vector) { let u = if n.y.abs() > 0.9 { Vector::X } else { Vector::Y.cross(n).normalize_or(Vector::X) }; (u, n.cross(u)) }
fn smooth(t: f32) -> f32 { let t = t.clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }
/// how far into the thing a hollow is felt
fn far(deep: f32) -> f32 { deep * 2.6 + 0.25 }

impl Shell {
    pub fn of(parts: &[Part]) -> Option<Shell> {
        let (mut lo, mut hi, mut n) = (Vector::splat(1e9), Vector::splat(-1e9), 0);
        for p in parts.iter().filter(|p| p.v[f::HOLD] == HOLD_WELD || p.v[f::HOLD] == HOLD_NAIL) {
            let e = reach(p.half, p.at.rotation);
            lo = lo.min(p.at.translation - e);
            hi = hi.max(p.at.translation + e);
            n += 1;
        }
        (n > 0).then(|| Shell { mid: (lo + hi) * 0.5, half: (hi - lo) * 0.5 })
    }
}

/// how far the hollows move a point of the shell; `face`: as if it were on the face that was struck
pub fn buckle(p: Vector, marks: &[Mark], s: &Shell, face: bool) -> Vector {
    let mut o = Vector::ZERO;
    for m in marks {
        if m.deep <= 0.0 { continue; }
        let d = p - m.at;
        let (u, v) = axes(m.n);
        let (x, y, z) = (d.dot(u), d.dot(v), d.dot(m.n));
        let q = ((x.abs() - m.core[0]).max(0.0).powi(2) + (y.abs() - m.core[1]).max(0.0).powi(2)).sqrt() / m.r;
        if q >= 1.0 { continue; }
        let long = far(m.deep);
        let a = if face { 1.0 } else { 1.0 - (z / long).clamp(0.0, 1.0) };
        if a <= 0.0 { continue; }
        let k = (1.0 - q * q).powf(1.35);
        // (a rail or a post is where two faces meet: it holds the sheet back, but not from what is right on it)
        let c = p - s.mid;
        let g = [(s.half.x - c.x.abs()).max(0.0), (s.half.y - c.y.abs()).max(0.0), (s.half.z - c.z.abs()).max(0.0)];
        let edge = g[0].max(g[1]).min(g[0].min(g[1]).max(g[2]));
        let stiff = 0.3 + 0.7 * (m.deep / 0.6).min(1.0);
        let hold = 1.0 - (1.0 - stiff) * (1.0 - smooth(edge / 0.4)) * smooth(q * 2.5);
        let t = (m.seed % 628) as f32 * 0.01;
        let w = y.atan2(x);
        let fold = 1.0 + 0.2 * q * ((w * 3.0 + t).sin() + 0.6 * (w * 5.0 - t * 1.7).sin());
        o += m.n * (m.deep * k * hold * a * fold);
        // (what is behind the struck face is squeezed, and folds outwards)
        if !face && z > 0.0 {
            let c3 = |a: f32, h: f32| { let t = (a / h.max(1e-3)).clamp(-1.0, 1.0); t * t * t };
            let out = Vector::new(c3(c.x, s.half.x), c3(c.y, s.half.y), c3(c.z, s.half.z));
            let out = out - m.n * out.dot(m.n);
            o += out * (m.deep * 0.3 * k * (z / long * std::f32::consts::PI * 2.0).sin() * a);
        }
    }
    o
}
/// where along one of a part's ways its triangles need a line for the hollow to show
pub fn cuts(m: &Mark, way: usize, put: &mut impl FnMut(f32)) {
    let (u, v) = axes_of(m);
    let (n, a, b) = (m.n[way].abs(), u[way].abs(), v[way].abs());
    if n > a && n > b { for k in [0.0f32, 0.12, 0.25, 0.4, 0.55, 0.75, 1.0] { put(m.at[way] + m.n[way] * far(m.deep) * k); } return; }
    let c = if a > b { m.core[0] } else { m.core[1] };
    for k in [0.0f32, 0.3, 0.6, 1.0, 0.15, 0.8, 0.45] { put(m.at[way] + c + m.r * k); put(m.at[way] - c - m.r * k); }
    put(m.at[way]);
}
/// (a mark turned into a part's axes keeps its own across and up)
fn axes_of(m: &Mark) -> (Vector, Vector) { axes(m.n) }

impl Matter {
    /// how stiff a side is where it is struck: J for its first metre to the power 1.5
    fn stiff(&self, slot: usize, k: usize, n: Vector, core: [f32; 2]) -> f32 {
        let t = self.things[slot].as_ref().unwrap();
        let p = &t.parts[k];
        if p.v[f::HOLD] == HOLD_NAIL { return LEANS; }
        if t.car {
            let kg: f32 = t.parts.iter().filter(|p| !p.gone).map(|p| p.kg).sum();
            // (its front, its tail, its sides, its roof; a post finds less of it to push against than a wall does)
            let face = if n.y.abs() > 0.7 { 0.12 } else if n.x < -0.5 { 1.0 } else { 0.7 };
            let half = t.shell.map_or(1.0, |s| s.half.dot(axes(n).0.abs()).min(s.half.z)).max(0.05);
            return 330.0 * kg * face * (0.45 + 0.55 * (core[0] / half).min(1.0)) * p.v[f::TOUGH].max(0.05);
        }
        let th = if p.v[f::THICK] > 0.0 { p.v[f::THICK] * 0.001 } else { 0.002 };
        // (under a millimetre it creases where it would have stretched)
        6.0 * p.v[f::YIELD].max(0.01) * 1e6 * th.powf(1.5) * p.v[f::TOUGH].max(0.05) * if th < 0.001 { 0.4 } else { 1.0 }
    }
    /// the hollow a blow is about to make in one side of it (a new one, or the one that is there already): which, and how
    /// wide the face is that drives it in
    fn dint(&mut self, ph: &Phys, slot: usize, b: &Blow, s: usize) -> Option<(usize, Vector, [f32; 2])> {
        let o = 1 - s;
        let dir = if s == 1 { b.n } else { -b.n };
        let t = self.things[slot].as_ref()?;
        let (sh, at) = (t.shell?, *ph.w.bodies.get(t.body)?.position());
        let n = at.rotation.inverse() * dir;
        // (a vehicle's sides are square: struck a little askew it still goes in straight)
        let n = if t.car { let a = n.abs(); if a.x > 0.8 { Vector::new(n.x.signum(), 0.0, 0.0) } else if a.z > 0.8 { Vector::new(0.0, 0.0, n.z.signum()) } else { n } } else { n };
        let car = t.car;
        let mut c = at.inverse_transform_point(b.p);
        let (u, v) = axes(n);
        // (the face that drives in: the other thing's part as it looks from here)
        let ok = b.key[o];
        let mut core = [0.03f32; 2];
        if let Some((h, q)) = (ok != NONE).then(|| self.things[ok as usize / PARTS].as_ref().and_then(|t| t.parts.get(ok as usize % PARTS).map(|p| (t.body, p)))).flatten() {
            if let Some(r) = ph.w.bodies.get(h) {
                let w = at.inverse() * (*r.position() * q.at);
                let e = reach(q.half, w.rotation);
                core = [e.dot(u.abs()) * 0.96, e.dot(v.abs()) * 0.96];
                let off = w.translation - c;
                c += u * off.dot(u) + v * off.dot(v);
            }
        } else if self.hook.mats[b.mat[o] as usize].ground { core = [9.0; 2]; }
        // (no wider than the face it is in)
        let fit = |c: &mut Vector, core: &mut [f32; 2]| for (w, a) in [(0, u), (1, v)] {
            let (h, m) = (sh.half.dot(a.abs()), sh.mid.dot(a));
            let x = c.dot(a);
            let (lo, hi) = ((x - core[w]).max(m - h), (x + core[w]).min(m + h));
            *c += a * ((lo + hi) * 0.5 - x);
            core[w] = ((hi - lo) * 0.5).max(0.01);
        };
        fit(&mut c, &mut core);
        // (a motorbike's wheel, forks and bars go back as one)
        if car && sh.half.z < 0.3 && n.x.abs() > 0.7 { core = [0.7; 2]; }
        let seed = self.count[0].wrapping_mul(0x9e37_79b9) ^ slot as u32;
        let t = self.things[slot].as_mut()?;
        // (struck again in the same place: the same hollow, deeper; a vehicle's front takes a wall's blocks side by side as one)
        let near = t.bent.iter().position(|m| m.n.dot(n) > 0.8 && { let d = c - m.at; [(0, u), (1, v)].iter().all(|(w, a)| d.dot(*a).abs() < if car { core[*w] + m.core[*w] + 0.12 } else { 0.3 * (core[*w] + m.core[*w]) + 0.05 }) });
        let nth = match near {
            Some(i) => {
                let m = &mut t.bent[i];
                if car {
                    let mut mid = m.at;
                    let wide = |c: f32| 0.45 + 0.55 * (c / sh.half.dot(u.abs()).min(sh.half.z).max(0.05)).min(1.0);
                    let was = wide(m.core[0]);
                    for (w, a) in [(0, u), (1, v)] {
                        let (x, y) = (m.at.dot(a), c.dot(a));
                        let (lo, hi) = ((x - m.core[w]).min(y - core[w]), (x + m.core[w]).max(y + core[w]));
                        mid += a * ((lo + hi) * 0.5 - x);
                        m.core[w] = (hi - lo) * 0.5;
                    }
                    m.at = mid;
                    // (the same work over a wider face goes less deep)
                    m.deep *= (was / wide(m.core[0])).min(1.0).powf(2.0 / 3.0);
                    core = m.core;
                } else { for w in 0..2 { m.core[w] = m.core[w].max(core[w]); } }
                i
            }
            None => {
                let m = Mark { at: c, n, r: 0.2, deep: 0.0, seed, core };
                if t.bent.len() < MOST { t.bent.push(m); t.bent.len() - 1 } else { let i = (0..MOST).min_by(|a, b| t.bent[*a].deep.total_cmp(&t.bent[*b].deep)).unwrap(); t.bent[i] = m; i }
            }
        };
        Some((nth, n, core))
    }
    fn deepest(&self, slot: usize, n: Vector) -> f32 {
        let t = self.things[slot].as_ref().unwrap();
        let h = t.shell.map_or(1.0, |s| s.half.dot(n.abs()));
        // (a rail or a sheet by itself has nothing behind it to stop at; a vehicle its engine, or its floor)
        if h < 0.15 { 1.2 } else if t.car { (h * 0.6).min(1.3) } else { h * 0.85 }
    }
    /// so many J into a shell at once: something small, or something that gave way before it did
    pub(super) fn cave(&mut self, ph: &Phys, slot: usize, k: usize, b: &Blow, s: usize, e: f32) {
        // (a bottle or a football leaves nothing on a car)
        if self.things[slot].as_ref().is_some_and(|t| t.car) && e < 25.0 { return; }
        let Some((nth, n, core)) = self.dint(ph, slot, b, s) else { return };
        let (stiff, most) = (self.stiff(slot, k, n, core), self.deepest(slot, n));
        let had = self.things[slot].as_ref().unwrap().bent[nth].deep;
        let deep = (had.powf(1.5) + e / stiff).powf(2.0 / 3.0).min(most.max(had));
        self.hollow(ph, slot, nth, deep);
    }
    /// a hollow as deep as so many N make
    pub(super) fn dig(&mut self, ph: &Phys, slot: usize, k: usize, b: &Blow, s: usize, force: f32) {
        let Some((nth, n, core)) = self.dint(ph, slot, b, s) else { return };
        let deep = (force / (1.5 * self.stiff(slot, k, n, core))).powi(2).min(self.deepest(slot, n));
        let had = self.things[slot].as_ref().unwrap().bent[nth].deep;
        self.hollow(ph, slot, nth, deep.max(had));
    }
    /// the two sides of a blow begin to go into one another
    pub(super) fn clash(&mut self, ph: &mut Phys, b: &Blow) {
        if self.crush.len() >= 16 { return; }
        let who = |k: u32| if k == NONE { NOBODY } else { k as usize / PARTS };
        // (they are on their way into one another already; unless this is a wall further in)
        let (hook, things) = (&self.hook, &self.things);
        let another = |c: &Crush| hook.crushing.iter().filter(|q| q.room).any(|q| (0..2).any(|s| c.side[s].slot == q.slot as usize && c.side[s].lead == q.lead && b.key.iter().any(|k| who(*k) == q.slot as usize
            && things[q.slot as usize].as_ref().and_then(|t| t.parts.get(*k as usize % PARTS)).is_some_and(|p| super::nearest(&p.at, p.half, q.dir) - q.lead.dot(q.dir) > super::FURTHER))));
        if self.crush.iter().any(|c| { let p = [c.side[0].body, c.side[1].body]; (p == b.body || p == [b.body[1], b.body[0]]) && !another(c) }) { return; }
        let mut side = [Side { slot: NOBODY, serial: 0, part: 0, body: None, nth: NOBODY, stiff: f32::INFINITY, share: 0.0, from: 0.0, most: f32::INFINITY, was: Vector::ZERO, lead: Vector::ZERO }; 2];
        for s in 0..2 {
            let (slot, dir) = (who(b.key[s]), if s == 1 { b.n } else { -b.n });
            side[s].body = b.body[s];
            if let Some(r) = b.body[s].and_then(|h| ph.w.bodies.get(h)) { side[s].was = r.linvel(); side[s].lead = r.position().inverse_transform_point(b.p); }
            if slot == NOBODY { continue; }
            side[s].slot = slot;
            side[s].part = b.key[s] as usize % PARTS;
            side[s].serial = self.things[slot].as_ref().map_or(0, |t| t.serial);
            let h = self.hook.hot[b.key[s] as usize];
            if h.nail {
                let t = self.things[slot].as_ref().unwrap();
                let n = ph.w.bodies.get(t.body).map_or(dir, |r| r.rotation().inverse() * dir);
                side[s].from = t.rack.dot(n).max(0.0) * PUSHED;
                side[s].stiff = LEANS;
                side[s].most = LEANT * PUSHED;
            } else if h.weld {
                let Some((nth, n, core)) = self.dint(ph, slot, b, s) else { continue };
                side[s].nth = nth;
                side[s].stiff = self.stiff(slot, b.key[s] as usize % PARTS, n, core);
                side[s].from = self.things[slot].as_ref().unwrap().bent[nth].deep;
                side[s].most = self.deepest(slot, n).max(side[s].from);
            }
        }
        let (a, c) = (side[0].stiff, side[1].stiff);
        if a.is_infinite() && c.is_infinite() { return; }
        side[0].share = if a.is_infinite() { 0.0 } else { 1.0 / (1.0 + (a / c).powi(2)) };
        side[1].share = 1.0 - side[0].share;
        let stiff = side.iter().filter(|s| s.share > 0.0).map(|s| s.stiff * s.share.powf(1.5)).sum();
        let from = side.iter().map(|s| s.from * s.share).sum();
        for (s, o) in [(0, 1), (1, 0)] {
            if side[s].slot == NOBODY { continue; }
            let dir = if s == 1 { b.n } else { -b.n };
            let dir = side[s].body.and_then(|h| ph.w.bodies.get(h)).map_or(dir, |r| r.rotation().inverse() * dir);
            let h = &self.hook.hot[b.key[s] as usize];
            let room = h.weld && !h.car;
            self.hook.crushing.push(super::Caving { slot: side[s].slot as u32, by: side[o].body, lead: side[s].lead, dir, room });
        }
        self.crush.push(Crush { side, n: -b.n, stiff, x: from, from, t: 0.0, gave: 0.0 });
    }
    fn hollow(&mut self, ph: &Phys, slot: usize, nth: usize, deep: f32) {
        let Some(t) = self.things[slot].as_mut() else { return };
        let car = t.car;
        let Some(m) = t.bent.get_mut(nth) else { return };
        m.deep = deep;
        m.r = if car { 0.1 + deep * 0.9 } else { 0.12 + deep * 2.0 };
        // (a vehicle's model is bent again only for what can be seen: rubble rattling on a bumper is not)
        let now: f32 = t.bent.iter().map(|m| m.deep + 0.15 * (m.core[0] + m.core[1])).sum();
        if !car || (now - t.seen).abs() > 0.004 { t.seen = now; t.dirty = true; }
        let _ = ph;
        if let Some(s) = t.shell { self.hook.shells[slot] = Some(Box::new((s, t.bent.clone()))); }
    }
    /// a nailed frame leaning so far at its top (its own axes): every part of it goes with it by how high it is
    pub(super) fn lean(&mut self, ph: &mut Phys, slot: usize, to: Vector) {
        let Some(t) = self.things[slot].as_mut() else { return };
        let Some(h) = t.shell.map(|s| s.mid.y + s.half.y) else { return };
        let by = to - t.rack;
        t.rack = to;
        t.dirty = true;
        for p in t.parts.iter_mut().filter(|p| !p.gone) {
            p.at.translation += by * (FOOT + (1.0 - FOOT) * p.at.translation.y / h);
            if let Some(c) = ph.w.colliders.get_mut(p.col) { c.set_position_wrt_parent(p.at); }
        }
    }
    /// what was joined to something stopped short goes on as it was going: a rider, a tank off its stand
    fn jolt(&mut self, ph: &mut Phys, slot: usize, was: Vector) {
        let Some(now) = self.things[slot].as_ref().and_then(|t| ph.w.bodies.get(t.body)).map(|b| b.linvel()) else { return };
        let dv = was - now;
        for k in 1..self.things[slot].as_ref().map_or(0, |t| t.parts.len()) {
            let p = &self.things[slot].as_ref().unwrap().parts[k];
            if p.gone || p.v[f::HOLD] != HOLD_LOOSE || 0.5 * p.kg * dv.length_squared() < p.v[f::HOLD_J] { continue; }
            let Some(n) = self.detach(ph, slot, k, Vector::ZERO, Vector::ZERO, 1) else { continue };
            if let Some(b) = self.things[n].as_ref().and_then(|t| ph.w.bodies.get_mut(t.body)) {
                let lift = dv.length() * 0.09;
                b.set_linvel(was * 0.94 + Vector::new(0.0, lift, 0.0), true);
                b.set_angvel(Vector::Y.cross(was) * 0.35, true);
            }
            let root = self.things[slot].as_ref().map_or(NONE, |t| t.root);
            self.touch(root);
        }
        self.settle(ph, slot);
    }
    /// a vehicle's wheels go back with what they are bolted to
    fn wheels(&mut self, ph: &mut Phys, slot: usize) {
        let Some(t) = self.things[slot].as_mut().filter(|t| t.car) else { return };
        let Some(s) = t.shell else { return };
        let home = super::def(t.kind);
        for p in t.parts.iter_mut().filter(|p| !p.gone && p.v[f::HOLD] == HOLD_LOOSE && MATS[p.mat as usize].id == "tyre") {
            let h = super::pose_of(home[p.nth as usize].at, home[p.nth as usize].turn).translation;
            let d = buckle(h, &t.bent, &s, false);
            p.at.translation = h + Vector::new(d.x, 0.0, d.z);
            if let Some(c) = ph.w.colliders.get_mut(p.col) { c.set_position_wrt_parent(p.at); }
        }
    }
    /// a step of everything that is on its way into something
    pub(super) fn crush(&mut self, ph: &mut Phys) {
        let mut i = 0;
        while i < self.crush.len() {
            let c = &self.crush[i];
            let (mut side, n, stiff, x, from, t) = (c.side, c.n, c.stiff, c.x, c.from, c.t + DT);
            // (one of them is no longer there)
            for s in &mut side { if s.slot != NOBODY && !self.things[s.slot].as_ref().is_some_and(|t| t.serial == s.serial) { s.body = None; s.share = 0.0; s.slot = NOBODY; } }
            let live = side.iter().any(|s| s.share > 0.0) && side.iter().zip(&c.side).all(|(a, b)| a.slot == b.slot);
            // where each is pushed: a vehicle level with its own middle (its springs keep it down), and what is light by the
            // vehicle's bumper, so that a low front takes the legs away and a flat one pushes ahead
            let car = |s: &Side| s.slot != NOBODY && self.things[s.slot].as_ref().is_some_and(|t| t.car);
            let kg = |s: &Side| s.body.and_then(|h| ph.w.bodies.get(h)).filter(|r| r.is_dynamic()).map_or(f32::INFINITY, |r| r.mass());
            let mut at = [Vector::ZERO; 2];
            for s in 0..2 {
                let o = 1 - s;
                let lead = if car(&side[s]) && !car(&side[o]) || side[o].body.is_none() { s } else { o };
                let Some(r) = side[lead].body.and_then(|h| ph.w.bodies.get(h)) else { continue };
                at[s] = r.position().transform_point(side[lead].lead);
                if car(&side[s]) { if let Some(r) = side[s].body.and_then(|h| ph.w.bodies.get(h)) { at[s].y = r.center_of_mass().y; } }
                else if car(&side[o]) && kg(&side[s]) < 0.5 * kg(&side[o]) {
                    let low = self.things[side[o].slot].as_ref().is_some_and(|t| t.parts[0].half.y < 0.35);
                    if let (true, Some(r)) = (low, side[o].body.and_then(|h| ph.w.bodies.get(h))) { at[s].y = at[s].y.min(r.translation().y + 0.55); }
                }
            }
            let body = |s: usize| side[s].body.and_then(|h| ph.w.bodies.get(h));
            let vel = |s: usize| body(s).filter(|r| r.is_dynamic()).map_or(0.0, |r| r.velocity_at_point(at[s]).dot(n));
            let light = |s: usize| body(s).filter(|r| r.is_dynamic()).map_or(0.0, |b| { let y = (at[s] - b.center_of_mass()).cross(n); 1.0 / b.mass().max(1e-3) + y.dot(b.mass_properties().effective_world_inv_inertia * y) });
            let (v, w) = (vel(1) - vel(0), light(0) + light(1));
            let deep = |x: f32| side.map(|s| s.from + s.share * (x - from).max(0.0));
            let mut on = live && v > 0.05 && t < 0.7 && w > 0.0;
            if on {
                let (mu, d) = (1.0 / w, v * DT);
                let had = 0.5 * mu * v * v;
                let room = side.iter().zip(deep(x)).filter(|(s, _)| s.share > 1e-3).map(|(s, d)| (s.most - d) / s.share).fold(f32::INFINITY, f32::min);
                let takes = stiff * ((x + d).powf(1.5) - x.powf(1.5));
                let (to, left) = if takes < had { (x + d, (2.0 * (had - takes) / mu).sqrt()) } else { ((x.powf(1.5) + had / stiff).powf(2.0 / 3.0), 0.0) };
                let to = to.min(x + room.max(0.0));
                let last = room <= d;
                on = left > 0.05;
                let j = n * (mu * (v - left));
                let d = deep(to);
                self.crush[i].x = to;
                self.crush[i].t = t;
                self.crush[i].gave += mu * (v - left);
                // (one of them has gone as far as it can: the other goes on by itself; a nailed frame has let go)
                if last {
                    let full = |s: usize| side[s].share < 1e-3 || side[s].most - deep(to)[s] < 2e-3;
                    match (full(0), full(1)) {
                        (true, false) | (false, true) if side.iter().all(|s| s.stiff.is_finite() && s.most != LEANT * PUSHED) => {
                            let s = full(0) as usize;
                            let at = deep(to);
                            let c = &mut self.crush[i];
                            for k in 0..2 { c.side[k].from = at[k]; c.side[k].share = (k == s) as u8 as f32; }
                            c.stiff = side[s].stiff;
                            c.x = at[s];
                            c.from = at[s];
                        }
                        _ => on = false,
                    }
                }
                for s in 0..2 {
                    if let Some(b) = side[s].body.and_then(|h| ph.w.bodies.get_mut(h)).filter(|b| b.is_dynamic()) { b.apply_impulse_at_point(if s == 0 { j } else { -j }, at[s], true); }
                    if side[s].slot == NOBODY || side[s].share < 1e-3 { continue; }
                    if side[s].nth != NOBODY { self.hollow(ph, side[s].slot, side[s].nth, d[s]); }
                    else if let Some(r) = side[s].body.and_then(|h| ph.w.bodies.get(h)) {
                        let mut q = r.rotation().inverse() * if s == 0 { n } else { -n };
                        q.y = 0.0;
                        let q = q.normalize_or(Vector::ZERO);
                        let had = self.things[side[s].slot].as_ref().map_or(Vector::ZERO, |t| t.rack);
                        self.lean(ph, side[s].slot, had + q * (d[s] / PUSHED - had.dot(q)).max(0.0));
                    }
                }
            }
            if on { i += 1; continue; }
            let gave = self.crush.swap_remove(i).gave;
            if cfg!(test) && std::env::var("TRACE").is_ok() { eprintln!("  t{:.3} crush over: live {live} v{v:.2} t{t:.2} x{x:.2} share {:.2?} from {:.2?} most {:.2?} stiff {:.0?} at {at:.2?}", ph.time, side.map(|s| s.share), side.map(|s| s.from), side.map(|s| s.most), side.map(|s| s.stiff)); }
            for s in 0..2 {
                let o = 1 - s;
                if let Some(q) = self.hook.crushing.iter().position(|q| side[s].slot != NOBODY && q.slot == side[s].slot as u32 && q.by == side[o].body && q.lead == side[s].lead) { self.hook.crushing.swap_remove(q); }
                if side[s].slot == NOBODY { continue; }
                let (slot, k) = (side[s].slot, side[s].part);
                self.wheels(ph, slot);
                self.heat(slot);
                self.jolt(ph, slot, side[s].was);
                let Some(th) = self.things[slot].as_ref() else { continue };
                // (a frame leant as far as its nails hold: its posts snap, and what they carried comes down in one)
                if th.rack.length() > LEANT * 0.97 {
                    let posts: Vec<usize> = (0..th.parts.len()).filter(|k| { let p = &th.parts[*k]; !p.gone && p.on == 0 && p.v[f::HOLD] == HOLD_NAIL }).collect();
                    for k in posts { self.detach(ph, slot, k, Vector::ZERO, Vector::ZERO, 1); }
                    self.settle(ph, slot);
                    continue;
                }
                // (a heavy post: what it was given turns it about its foot, less what its foot stood for as long)
                let p = &th.parts[k];
                if p.v[f::HOLD] == HOLD_ROOT && !p.gone && self.hook.hot[slot * PARTS + k].post {
                    let tall = p.half.y * 2.0;
                    let arm = 0.55f32;
                    let about = p.kg * tall * tall / 3.0;
                    let w = (gave * arm - p.v[f::HOLD_J] / 1.45 * t) / about;
                    // (most of the blow went into the striker's own metal and the ground: a light pole is not thrown over by all of it)
                    let w = w.min((2.0 * 0.12 * stiff * (x.max(from).powf(1.5) - from.powf(1.5)) / about).sqrt());
                    if w > 0.02 {
                        let at = ph.w.bodies.get(th.body).map_or(Vector::ZERO, |r| r.position().transform_point(p.at.translation - p.at.rotation * Vector::new(0.0, p.half.y - arm, 0.0)));
                        self.fold(ph, slot, k, if s == 0 { n } else { -n } * (w * arm), at);
                    }
                }
            }
            // (whoever has gone takes no pair with them)
            let things = &self.things;
            self.hook.crushing.retain(|q| things[q.slot as usize].is_some());
        }
    }
    /// a post struck past what its foot stands leans over at it. It goes on by what it was given, slowed by bending its own foot
    /// (its J over the quarter turn that lays it flat), and stays where that ends
    pub(super) fn fold(&mut self, ph: &mut Phys, slot: usize, k: usize, push: Vector, at: Vector) {
        let Some(t) = self.things[slot].as_ref() else { return };
        // (one post of several goes by itself; what hung on it is let go)
        let hangs = |mut i: usize| { for _ in 0..4 { if i == k { return true; } let on = t.parts[i].on; if on == 0 { return false; } i = on.trailing_zeros() as usize; } false };
        let alone = (0..t.parts.len()).all(|i| t.parts[i].gone || hangs(i));
        let (slot, k) = if alone { (slot, k) } else {
            let Some(s) = self.detach(ph, slot, k, Vector::ZERO, Vector::ZERO, 1) else { return };
            self.settle(ph, slot);
            (s, 0)
        };
        let Some(t) = self.things[slot].as_mut() else { return };
        let (h, serial, foot, bends) = (t.body, t.serial, t.parts[k].at.translation - t.parts[k].at.rotation * Vector::new(0.0, t.parts[k].half.y, 0.0), t.parts[k].v[f::HOLD_J] / 1.45);
        t.folded = true;
        t.dirty = true;
        let Some(b) = ph.w.bodies.get_mut(h) else { return };
        if !b.is_dynamic() {
            b.set_body_type(RigidBodyType::Dynamic, true);
            b.recompute_mass_properties_from_colliders(&ph.w.colliders);
        }
        b.set_angular_damping(0.4);
        let base = b.position().transform_point(foot);
        let old = self.pegs.iter().position(|p| p.slot == slot && p.serial == serial);
        let axis = old.map_or_else(|| Vector::Y.cross(push).normalize_or(Vector::X), |i| *b.rotation() * self.pegs[i].axis);
        let r = at - base;
        let arm = axis.cross(r).length().max(0.25);
        let w = push.dot(axis.cross(r).normalize_or(Vector::ZERO)) / arm;
        b.set_angvel(axis * w, true);
        b.set_linvel((axis * w).cross(b.center_of_mass() - base), true);
        if let Some(i) = old { self.pegs[i].still = false; } else {
            let q = *b.rotation();
            let own = q.inverse() * axis;
            let peg = ph.w.insert_body(RigidBodyBuilder::fixed().pose(Pose::from_parts(base, q)));
            ph.w.insert_impulse_joint(peg, h, RevoluteJointBuilder::new(own).local_anchor1(Vector::ZERO).local_anchor2(foot).limits([-1.5, 1.5]).contacts_enabled(false));
            self.pegs.push(Peg { slot, serial, body: peg, axis: own, foot, bends, still: false });
        }
        self.heat(slot);
    }
    /// the feet of what is leaning, a step: each takes what bending it takes, and holds once there is no more
    pub(super) fn feet(&mut self, ph: &mut Phys) {
        self.hook.feet.clear();
        for i in 0..self.pegs.len() {
            let p = &self.pegs[i];
            if p.still { continue; }
            let (slot, foot, bends) = (p.slot, p.foot, p.bends);
            let Some(b) = self.things[slot].as_ref().filter(|t| t.serial == p.serial).and_then(|t| ph.w.bodies.get_mut(t.body)) else { continue };
            let axis = *b.rotation() * p.axis;
            let base = b.position().transform_point(foot);
            self.hook.feet.push((slot as u32, base));
            let r = b.center_of_mass() - base;
            let own = 1.0 / axis.dot(b.mass_properties().effective_world_inv_inertia * axis).max(1e-6);
            let about = own + b.mass() * axis.cross(r).length_squared();
            let (w, by) = (b.angvel().dot(axis), bends * DT / about);
            // (its own weight goes on pulling it over: it stays only if its foot holds that too)
            let pull = b.mass() * 9.81 * (r.x * r.x + r.z * r.z).sqrt();
            let w = if w.abs() > by { w - by * w.signum() } else { 0.0 };
            b.set_angvel(axis * w, true);
            b.set_linvel((axis * w).cross(r), true);
            if w == 0.0 && pull < bends { b.set_body_type(RigidBodyType::Fixed, true); self.pegs[i].still = true; self.heat(slot); }
        }
    }
}
/// what a leaning post turns on: whose, the body, the axis and the foot in the post's own axes, and Nm its foot bends at
pub struct Peg { pub slot: usize, pub serial: u32, pub body: RigidBodyHandle, pub axis: Vector, pub foot: Vector, pub bends: f32, pub still: bool }
