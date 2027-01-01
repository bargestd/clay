//! What stands in the terminal, changed by hand: each thing picked by a ray, moved, turned, copied, taken away, and what bars the way at it with it. A hall keeps its own things' records; the walk
//! (one for all three halls) keeps which of its blocks go with which. Everything that differs from how it was made can be read out and put back: that is what is saved.
//! Matrices and rays are in three's axes (x, up, -y), as the places of the parts are. Nothing here runs until an editor opens it (`edit_open`).
use crate::hall::Hall;
use wasm_bindgen::prelude::*;

/// one copy: where it is, which one it was made from (itself, or the one copied), whether it is there
#[derive(Clone, Copy)]
pub struct One { m: [f32; 16], of: u32, on: bool }
#[derive(Default)]
pub struct Edits { /** a part's own box, in its own axes */ boxes: Vec<[f32; 6]>, was: Vec<Vec<[f32; 16]>>, all: Vec<Vec<One>>, /** whose copies are not moved: doors, steps, belts and what holds them */ fixed: Vec<bool>, /** a thing's blocks: their corners from its own middle, their heights, which they are */ held: std::collections::HashMap<u32, Vec<Held>> }
#[derive(Clone, Copy)]
struct Held { at: [[f32; 2]; 4], z: [f32; 2], i: usize }

type V = [f32; 3];
fn dot(a: V, b: V) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn inv(m: &[f32], p: V, w: f32) -> V { let q = [p[0] - m[12] * w, p[1] - m[13] * w, p[2] - m[14] * w]; std::array::from_fn(|k| { let a = [m[k * 4], m[k * 4 + 1], m[k * 4 + 2]]; dot(q, a) / dot(a, a) }) }
fn out(m: &[f32], p: V) -> V { std::array::from_fn(|k| m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + m[12 + k]) }
fn slab(b: &[f32; 6], o: V, d: V) -> Option<f32> { let (mut a, mut z) = (0.0f32, f32::MAX); for k in 0..3 { let i = 1.0 / if d[k].abs() < 1e-9 { 1e-9 } else { d[k] }; let (u, v) = ((b[k] - o[k]) * i, (b[k + 3] - o[k]) * i); a = a.max(u.min(v)); z = z.min(u.max(v)); } (a <= z).then_some(a) }
fn hit(a: V, b: V, c: V, o: V, d: V) -> Option<f32> { let s = |p: V, q: V| [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; let x = |p: V, q: V| [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; let (e, f) = (s(b, a), s(c, a)); let h = x(d, f); let g = dot(e, h); if g.abs() < 1e-10 { return None; } let t = s(o, a); let u = dot(t, h) / g; let q = x(t, e); let v = dot(d, q) / g; if u < 0.0 || v < 0.0 || u + v > 1.0 { return None; } let r = dot(f, q) / g; (r > 0.01).then_some(r) }
fn of(m: &accra_rooms::Mesh, i: u32) -> V { let i = i as usize * 3; [m.pos[i], m.pos[i + 1], m.pos[i + 2]] }
fn meets(m: &accra_rooms::Mesh, o: V, d: V) -> Option<f32> { m.idx.chunks_exact(3).filter_map(|t| hit(of(m, t[0]), of(m, t[1]), of(m, t[2]), o, d)).min_by(f32::total_cmp) }

#[wasm_bindgen]
impl Hall {
    /// its things made ready to be edited; `boxes`: six floats a part where the page has a model of its own for it (least, most), else zeros
    pub fn edit_open(&mut self, boxes: &[f32]) {
        if !self.edits.all.is_empty() { return; } let doors: Vec<usize> = self.moves.doors.iter().map(|d| d.part).collect(); let e = &mut self.edits;
        for (k, p) in self.parts.iter().enumerate() {
            let own = boxes.get(k * 6..k * 6 + 6).filter(|b| b[3] > b[0]); let mut b = [f32::MAX, f32::MAX, f32::MAX, f32::MIN, f32::MIN, f32::MIN];
            if let Some(q) = own { b.copy_from_slice(q); } else { for i in 0..p.mesh.pos.len() / 3 { let q = of(&p.mesh, i as u32); for a in 0..3 { b[a] = b[a].min(q[a]); b[a + 3] = b[a + 3].max(q[a]); } } } if b[3] < b[0] { b = [-0.2, 0.0, -0.2, 0.2, 0.5, 0.2]; }
            let was: Vec<[f32; 16]> = p.at.chunks_exact(16).map(|m| m.try_into().unwrap()).collect(); e.all.push(was.iter().enumerate().map(|(i, m)| One { m: *m, of: i as u32, on: true }).collect()); e.was.push(was); e.boxes.push(b); e.fixed.push(self.moves.runs(k) || doors.contains(&k) || matches!(p.name, "belt" | "foot" | "bolt" | "step"));
        }
    }
    pub fn edit_fixed(&self, k: usize) -> bool { self.edits.fixed[k] }
    pub fn edit_box(&self, k: usize) -> Vec<f32> { self.edits.boxes[k].to_vec() }
    /// the nearest thing on a ray (its way one metre long) before `far`: how far, which part, which one; nothing: empty
    pub fn edit_pick(&self, ox: f32, oy: f32, oz: f32, dx: f32, dy: f32, dz: f32, far: f32) -> Vec<f32> {
        let (o, d) = ([ox, oy, oz], [dx, dy, dz]); let wall = [&self.solid, &self.roof].iter().filter_map(|m| meets(m, o, d)).fold(far, f32::min) + 0.02; let mut best = (wall, usize::MAX, 0);
        for (k, all) in self.edits.all.iter().enumerate() { if self.edits.fixed[k] { continue; } let b = self.edits.boxes[k]; let b = [b[0] - 0.01, b[1] - 0.01, b[2] - 0.01, b[3] + 0.01, b[4] + 0.01, b[5] + 0.01];
            for (i, q) in all.iter().enumerate() { if !q.on { continue; } let (p, v) = (inv(&q.m, o, 1.0), inv(&q.m, d, 0.0)); let Some(t) = slab(&b, p, v) else { continue; }; if t >= best.0 { continue; } let t = if self.parts[k].mesh.idx.is_empty() { Some(t) } else { meets(&self.parts[k].mesh, p, v) }; if let Some(t) = t.filter(|t| *t < best.0) { best = (t, k, i); } } }
        if best.1 == usize::MAX { vec![] } else { vec![best.0, best.1 as f32, best.2 as f32] }
    }
    /// how far a ray goes before a wall or a floor
    pub fn edit_wall(&self, ox: f32, oy: f32, oz: f32, dx: f32, dy: f32, dz: f32) -> f32 { meets(&self.solid, [ox, oy, oz], [dx, dy, dz]).unwrap_or(1e9) }
    pub fn edit_at(&self, k: usize, i: usize) -> Vec<f32> { self.edits.all[k].get(i).map_or(vec![], |q| q.m.to_vec()) }
    pub fn edit_on(&self, k: usize, i: usize) -> bool { self.edits.all[k].get(i).is_some_and(|q| q.on) }
    /// which one it was first made from, and where that stood when the terminal was made
    pub fn edit_from(&self, k: usize, i: usize) -> u32 { self.edits.all[k].get(i).map_or(i as u32, |q| q.of) }
    pub fn edit_was(&self, k: usize, i: usize) -> Vec<f32> { self.edits.was[k][self.edit_from(k, i) as usize].to_vec() }
    /// the number a new one of a part gets
    pub fn edit_next(&self, k: usize) -> usize { self.edits.all[k].len() }
    /// one set so: where, from which it was made, there or not. The part's places follow
    pub fn edit_put(&mut self, k: usize, i: usize, from: u32, on: bool, m: &[f32]) {
        let all = &mut self.edits.all[k]; let Ok(m) = <[f32; 16]>::try_from(m) else { return; }; if from as usize >= self.edits.was[k].len() || i > all.len() + 4096 { return; }
        while all.len() <= i { all.push(One { m, of: from, on: false }); } all[i] = One { m, of: from, on }; self.parts[k].at = all.iter().filter(|q| q.on).flat_map(|q| q.m).collect();
    }
    /// all that differs from how it was made, twenty floats each: part, which, from which, there or not, where
    pub fn edit_changed(&self) -> Vec<f32> {
        let mut o = vec![]; for (k, all) in self.edits.all.iter().enumerate() { let was = &self.edits.was[k]; for (i, q) in all.iter().enumerate() { let same = match was.get(i) { Some(w) => q.on && w.iter().zip(&q.m).all(|(a, b)| (a - b).abs() < 1e-4), None => !q.on }; if !same { o.extend([k as f32, i as f32, q.of as f32, q.on as u8 as f32]); o.extend(q.m); } } } o
    }
    /// (asked of the hall whose walk is everybody's) what bars the way at a thing goes where it goes. `key`: the thing; `from`: the one it was made from, which stood at `was`; `b` its own box
    pub fn edit_walk(&mut self, key: u32, from: u32, was: &[f32], b: &[f32], on: bool, m: &[f32]) {
        if !self.edits.held.contains_key(&from) {
            // (the blocks that are this thing's and no other's: those that lie wholly in the oblong it stands on, and a little)
            let c: Vec<V> = (0..4).map(|i| out(was, [b[if i & 1 > 0 { 3 } else { 0 }], b[1], b[if i & 2 > 0 { 5 } else { 2 }]])).collect(); let f = |k: usize, s: f32| c.iter().map(|q| q[k] * s).fold(f32::MAX, f32::min) * s; let (x0, x1, y0, y1) = (f(0, 1.0) - 0.3, f(0, -1.0) + 0.3, -f(2, -1.0) - 0.3, -f(2, 1.0) + 0.3); let foot = was[13] + b[1];
            let taken: std::collections::HashSet<usize> = self.edits.held.values().flatten().map(|h| h.i).collect();
            let held = self.walk.blocks.iter().enumerate().filter(|(i, q)| q[0] >= x0 && q[2] <= x1 && q[1] >= y0 && q[3] <= y1 && q[4] < foot + 0.4 && q[5] > foot + 0.1 && !taken.contains(i)).map(|(i, q)| Held { at: [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]].map(|p| { let v = inv(was, [p[0], was[13], -p[1]], 1.0); [v[0], v[2]] }), z: [q[4] - was[13], q[5] - was[13]], i }).collect(); self.edits.held.insert(from, held);
        }
        if !self.edits.held.contains_key(&key) { let n = self.walk.blocks.len(); let own: Vec<Held> = self.edits.held[&from].iter().enumerate().map(|(k, h)| Held { i: n + k, ..*h }).collect(); self.walk.blocks.extend(own.iter().map(|_| [0.0f32; 6])); self.edits.held.insert(key, own); }
        let held = self.edits.held[&key].clone(); for h in &held { let c = h.at.map(|p| out(m, [p[0], 0.0, p[1]])); let f = |k: usize, s: f32| c.iter().map(|q| q[k] * s).fold(f32::MAX, f32::min) * s; self.walk.blocks[h.i] = if on { [f(0, 1.0), -f(2, -1.0), f(0, -1.0), -f(2, 1.0), m[13] + h.z[0], m[13] + h.z[1]] } else { [0.0, 0.0, 0.0, 0.0, -900.0, -899.0] }; } if !held.is_empty() { self.walk.sort(); }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_thing_moved_takes_its_block_with_it() {
        let mut h = Hall::new(0, 2); h.edit_open(&[]); let k = h.parts.iter().position(|p| p.name == "podium" || p.name == "bin").unwrap(); let (n, blocks) = (h.parts[k].at.len(), h.walk.blocks.clone()); let was = h.edit_at(k, 0); let b = h.edit_box(k); let p = [was[12], was[13], was[14]];
        // (picked from before it, through nothing)
        let eye = [p[0] + 0.043, p[1] + 2.2, p[2] + 0.031]; let got = h.edit_pick(eye[0], eye[1], eye[2], 0.0, -1.0, 0.0, 9.0); assert_eq!((got[1] as usize, got[2] as usize), (k, 0));
        let at = |h: &Hall, p: [f32; 3]| h.walk.blocks.iter().filter(|q| q[0] < p[0] && q[2] > p[0] && q[1] < -p[2] && q[3] > -p[2] && q[4] < p[1] + 0.3 && q[5] > p[1] + 0.3).count(); let here = at(&h, p); assert!(here > 0);
        let mut m = was.clone(); m[12] += 1.5; h.edit_put(k, 0, 0, true, &m); h.edit_walk(7, 7, &was, &b, true, &m); assert_eq!(at(&h, p), here - 1); let q = [m[12], m[13], m[14]]; let there = at(&h, q); assert!(there > 0); assert_eq!(h.edit_changed().len(), 20);
        // (a copy has its own; taken away it bars nothing; put back, all is as it was)
        let i = h.edit_next(k); let mut c = was.clone(); c[14] += 3.0; h.edit_put(k, i, 0, true, &c); h.edit_walk(8, 7, &was, &b, true, &c); assert!(at(&h, [c[12], c[13], c[14]]) > 0); assert_eq!(h.parts[k].at.len(), n + 16); h.edit_put(k, i, 0, false, &c); h.edit_walk(8, 7, &was, &b, false, &c); assert_eq!(h.parts[k].at.len(), n);
        h.edit_put(k, 0, 0, true, &was); h.edit_walk(7, 7, &was, &b, true, &was); assert!(h.edit_changed().is_empty()); for (a, b) in blocks.iter().zip(&h.walk.blocks) { for k in 0..6 { assert!((a[k] - b[k]).abs() < 0.001, "{a:?} {b:?}"); } }
    }
}
